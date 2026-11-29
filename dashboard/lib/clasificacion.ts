import "server-only";
import { aTipo } from "./datos";
import { claveDeEnlace } from "./enlaces";
import { vencimientoTema, type Plazo } from "./plazos";
import { supabaseAdmin } from "./supabase-admin";
import type { EstadoPendiente } from "./tipos";

export interface Clasificado {
  nombre: string;
  tipo: string;
}

/**
 * Guarda tipo, nombre y plazo de un tema y recalcula sus pendientes sin cerrar,
 * contando el plazo desde el mensaje ajeno. `nombre` null = conserva el que tenga.
 * La usan el formulario del dashboard y los botones de Telegram.
 */
export async function aplicarClasificacion(temaId: number, tipoId: number, nombre: string | null, plazo: Plazo, enlace: string | null = null): Promise<Clasificado> {
  const sb = supabaseAdmin();
  const [{ data: tipoFila, error: errTipo }, { data: tema, error: errTemaLeer }] = await Promise.all([
    sb.from("tipo_actividad").select("id, nombre, plazo_horas, plazo_fin_de_mes, secciones").eq("id", tipoId).single(),
    sb.from("tema").select("titulo, nombre, url, clave, iniciado_en, foro(id, nombre, tipo, url_feed)").eq("id", temaId).single(),
  ]);
  if (errTipo || !tipoFila) throw new Error("Ese tipo no existe.");
  if (errTemaLeer || !tema) throw new Error("Ese tema no existe.");
  const tipo = aTipo(tipoFila);
  const nombreFinal = nombre ?? ((tema.nombre as string | null) || (tema.titulo as string));
  const inicio = tema.iniciado_en ? new Date(tema.iniciado_en as string) : null;

  // Enlace corregido (p. ej. pegaste el de tu última respuesta en vez del tema)
  const cambiosEnlace: { url?: string; clave?: string } = {};
  if (enlace && enlace !== tema.url) {
    const f = tema.foro as unknown as { id: number; nombre: string; tipo: "smf" | "foroactivo"; url_feed: string };
    let clave: string | null = null;
    try {
      clave = claveDeEnlace({ id: f.id, nombre: f.nombre, tipo: f.tipo, urlFeed: f.url_feed }, enlace);
    } catch {
      clave = null;
    }
    if (!clave || new URL(enlace).host !== new URL(f.url_feed).host) throw new Error(`Ese enlace no es de un tema de ${f.nombre}.`);
    if (clave !== tema.clave) {
      const { data: otro } = await sb.from("tema").select("id").eq("foro_id", f.id).eq("clave", clave).neq("id", temaId).maybeSingle();
      if (otro) throw new Error("Ese enlace es de otro tema que ya sigues.");
    }
    Object.assign(cambiosEnlace, { url: enlace, clave });
  }

  const { error: errTema } = await sb
    .from("tema")
    .update({ tipo_id: tipoId, nombre: nombreFinal, plazo_modo: plazo.modo, plazo_horas: plazo.horas, vence_el: plazo.venceEl, clasificado: true, ...cambiosEnlace })
    .eq("id", temaId);
  if (errTema) throw new Error(`No se pudo guardar: ${errTema.message}`);

  const { data: abiertos, error: errPend } = await sb.from("pendiente").select("id, creado_en, estado").eq("tema_id", temaId).in("estado", ["abierto", "atrasado", "dormido"]);
  if (errPend) throw new Error(`Tema guardado, pero no se pudo actualizar su pendiente: ${errPend.message}`);

  const ahora = Date.now();
  for (const p of abiertos as { id: number; creado_en: string; estado: EstadoPendiente }[]) {
    const vence = vencimientoTema(plazo, tipo, new Date(p.creado_en), inicio);
    const estado: EstadoPendiente = vence ? (vence.getTime() < ahora ? "atrasado" : "abierto") : p.estado === "atrasado" ? "abierto" : p.estado;
    const { error } = await sb
      .from("pendiente")
      .update({ tipo_id: tipoId, titulo: nombreFinal, vence_en: vence?.toISOString() ?? null, estado })
      .eq("id", p.id);
    if (error) throw new Error(`Tema guardado, pero no su pendiente: ${error.message}`);
  }
  return { nombre: nombreFinal, tipo: tipo.nombre };
}
