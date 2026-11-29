import "server-only";
import { datosDemo, modoDemo } from "./demo";
import { supabaseAdmin } from "./supabase-admin";
import type { Checkin, Datos, EstadoPendiente, Pendiente, PlazoModo, RespuestaCheckin, Tema, TipoActividad } from "./tipos";

// Forma de las filas que devuelve PostgREST con las relaciones embebidas
interface Nombre {
  nombre: string;
}
interface FilaPendiente {
  id: number;
  tema_id: number | null;
  titulo: string;
  creado_en: string;
  vence_en: string | null;
  cerrado_en: string | null;
  estado: EstadoPendiente;
  tipo_actividad: Nombre | null;
  tema: { url: string; nombre: string | null; titulo: string; clasificado: boolean; foro: Nombre | null; personaje: Nombre | null } | null;
}
interface FilaTema {
  id: number;
  titulo: string;
  nombre: string | null;
  url: string;
  seccion: string | null;
  estado: "activo" | "archivado";
  tipo_id: number | null;
  clasificado: boolean;
  plazo_modo: PlazoModo;
  plazo_horas: number | null;
  vence_el: string | null;
  foro: Nombre | null;
  personaje: Nombre | null;
  tipo_actividad: Nombre | null;
  mensaje: { publicado_en: string }[];
}
interface FilaTipo {
  id: number;
  nombre: string;
  plazo_horas: number | null;
  plazo_fin_de_mes: boolean;
  secciones: string[] | null;
}
interface FilaCheckin {
  fecha: string;
  respuesta: RespuestaCheckin;
  nota: string | null;
}

/** Todo lo que muestra el dashboard: 4 consultas. Con un solo usuario el volumen es pequeño. */
export async function obtenerDatos(): Promise<Datos> {
  if (modoDemo()) return datosDemo();
  const sb = supabaseAdmin();

  const [pendientes, temas, checkins, tipos, foros, personajes] = await Promise.all([
    sb
      .from("pendiente")
      .select(
        "id, tema_id, titulo, creado_en, vence_en, cerrado_en, estado, tipo_actividad(nombre), tema(url, nombre, titulo, clasificado, foro(nombre), personaje(nombre))",
      )
      .order("creado_en", { ascending: false })
      .limit(2000),
    sb
      .from("tema")
      .select(
        "id, titulo, nombre, url, seccion, estado, tipo_id, clasificado, plazo_modo, plazo_horas, vence_el, foro(nombre), personaje(nombre), tipo_actividad(nombre), mensaje(publicado_en)",
      )
      .order("id", { ascending: false })
      .order("publicado_en", { referencedTable: "mensaje", ascending: true })
      .limit(1, { referencedTable: "mensaje" }),
    sb.from("checkin").select("fecha, respuesta, nota").order("fecha", { ascending: false }).limit(400),
    sb.from("tipo_actividad").select("id, nombre, plazo_horas, plazo_fin_de_mes, secciones").order("id"),
    sb.from("foro").select("*").order("id"), // "*": revisado_en llega con la migración 0011
    sb.from("personaje").select("id, nombre, foro_id").order("nombre"),
  ]);
  for (const r of [pendientes, temas, checkins, tipos, foros, personajes]) if (r.error) throw new Error(r.error.message);

  return {
    pendientes: (pendientes.data as unknown as FilaPendiente[]).map(aPendiente),
    temas: (temas.data as unknown as FilaTema[]).map(aTema),
    checkins: checkins.data as FilaCheckin[] as Checkin[],
    tipos: (tipos.data as FilaTipo[]).map(aTipo),
    foros: (foros.data as { id: number; nombre: string; tipo: "smf" | "foroactivo"; url_feed: string; revisado_en?: string | null }[]).map((f) => ({
      id: f.id,
      nombre: f.nombre,
      tipo: f.tipo,
      urlFeed: f.url_feed,
      revisadoEn: f.revisado_en ?? null,
    })),
    personajes: (personajes.data as { id: number; nombre: string; foro_id: number }[]).map((p) => ({ id: p.id, nombre: p.nombre, foroId: p.foro_id })),
  };
}

function aPendiente(f: FilaPendiente): Pendiente {
  return {
    id: f.id,
    temaId: f.tema_id,
    titulo: f.tema?.nombre || f.tema?.titulo || f.titulo,
    url: f.tema?.url ?? null,
    foro: f.tema ? (f.tema.foro?.nombre ?? "—") : "Anotado a mano",
    personaje: f.tema?.personaje?.nombre ?? null,
    tipo: f.tipo_actividad?.nombre ?? null,
    conPlazo: f.vence_en !== null,
    sinClasificar: f.tema !== null && !f.tema.clasificado,
    manual: f.tema === null,
    creadoEn: f.creado_en,
    venceEn: f.vence_en,
    cerradoEn: f.cerrado_en,
    estado: f.estado,
  };
}

function aTema(f: FilaTema): Tema {
  return {
    id: f.id,
    titulo: f.titulo,
    nombre: f.nombre || f.titulo,
    url: f.url,
    foro: f.foro?.nombre ?? "—",
    seccion: f.seccion,
    personaje: f.personaje?.nombre ?? null,
    tipoId: f.tipo_id,
    tipo: f.tipo_actividad?.nombre ?? null,
    estado: f.estado,
    clasificado: f.clasificado,
    plazoModo: f.plazo_modo,
    plazoHoras: f.plazo_horas,
    venceEl: f.vence_el,
    detectadoEn: f.mensaje[0]?.publicado_en ?? null,
  };
}

export function aTipo(f: FilaTipo): TipoActividad {
  return { id: f.id, nombre: f.nombre, plazoHoras: f.plazo_horas, plazoFinDeMes: f.plazo_fin_de_mes, secciones: f.secciones ?? [] };
}
