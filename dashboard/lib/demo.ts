/** Modo demo: datos de ejemplo para ver el dashboard sin Supabase. Nunca en producción. */

import { diaUsuario } from "./fechas";
import type { Checkin, Datos, EstadoPendiente, Pendiente, Tema, TipoActividad } from "./tipos";

export const modoDemo = (): boolean => process.env.DATOS_DEMO === "1" && process.env.NODE_ENV !== "production";

const HORA = 3_600_000;
const HPH = "Harrypotterhead";
const ESG = "Eternal Spirit Gods";

export function datosDemo(ahora: Date = new Date()): Datos {
  const t = ahora.getTime();
  const iso = (horas: number): string => new Date(t + horas * HORA).toISOString();
  let id = 0;
  const p = (
    titulo: string,
    foro: string,
    personaje: string,
    tipo: string | null,
    plazoHoras: number | null,
    creadoHace: number,
    estado: EstadoPendiente,
    cerradoTras?: number,
  ): Pendiente => ({
    id: ++id,
    temaId: id,
    titulo,
    url: null,
    foro,
    personaje,
    tipo,
    conPlazo: plazoHoras !== null,
    sinClasificar: tipo === null,
    manual: false,
    creadoEn: iso(-creadoHace),
    venceEn: plazoHoras === null ? null : iso(plazoHoras - creadoHace),
    cerradoEn: cerradoTras === undefined ? null : iso(cerradoTras - creadoHace),
    estado,
  });

  const pendientes: Pendiente[] = [
    p("Duelo en el puente de piedra", HPH, "Elara Vance", "Duelo", 48, 44, "abierto"),
    p("Torneo de invierno: ronda 2", HPH, "Elara Vance", "Duelo", 48, 52, "atrasado"),
    p("El baile de los fundadores", HPH, "Teo Blackwood", "Dinámica corta", 72, 20, "abierto"),
    p("Cartas desde Ilvermorny", HPH, "Teo Blackwood", "Dinámica mensual", 600, 120, "abierto"),
    p("Clase de Transformaciones", HPH, "Elara Vance", "Clase", null, 30, "abierto"),
    p("El templo de las mareas", ESG, "Kael", "Narrada", null, 160, "dormido"),
    p("Ruinas del norte", ESG, "Ione", "Social", null, 6, "abierto"),
    p("Re: Caos en el callejón Knockturn", HPH, "Kristina", null, null, 3, "abierto"),
    p("Duelo amistoso en el patio", HPH, "Ulises", null, null, 1, "abierto"),
    { ...p("Carta para la profesora", "Anotado a mano", "", "", 30, 2, "abierto"), personaje: null, tipo: null, manual: true },
    // cerrados (para las métricas)
    ...Array.from({ length: 14 }, (_, i) =>
      p(`Duelo ${i + 1}`, HPH, i % 2 ? "Teo Blackwood" : "Elara Vance", "Duelo", 48, 24 * (i * 6 + 8), i % 5 === 0 ? "cerrado_tarde" : "cerrado_a_tiempo", i % 5 === 0 ? 60 : 10 + i * 2),
    ),
    ...Array.from({ length: 6 }, (_, i) =>
      p(`Dinámica ${i + 1}`, HPH, "Teo Blackwood", "Dinámica corta", 72, 24 * (i * 25 + 10), i === 2 ? "cerrado_tarde" : "cerrado_a_tiempo", i === 2 ? 90 : 30),
    ),
    ...Array.from({ length: 8 }, (_, i) => p(`Escena ${i + 1}`, ESG, i % 2 ? "Kael" : "Ione", "Social", null, 24 * (i * 9 + 4), "cerrado_a_tiempo", 20 + i * 9)),
  ];

  const tipos: TipoActividad[] = [
    { id: 1, nombre: "Duelo", plazoHoras: 48, plazoFinDeMes: false, secciones: [] },
    { id: 2, nombre: "Dinámica corta", plazoHoras: 72, plazoFinDeMes: false, secciones: [] },
    { id: 3, nombre: "Dinámica mensual", plazoHoras: null, plazoFinDeMes: true, secciones: [] },
    { id: 4, nombre: "Ministerio (con intervención)", plazoHoras: null, plazoFinDeMes: false, secciones: [] },
    { id: 5, nombre: "Clase", plazoHoras: null, plazoFinDeMes: false, secciones: [] },
    { id: 6, nombre: "Pociones", plazoHoras: null, plazoFinDeMes: false, secciones: [] },
    { id: 7, nombre: "Caminante", plazoHoras: null, plazoFinDeMes: false, secciones: [] },
    { id: 8, nombre: "Narrada", plazoHoras: null, plazoFinDeMes: false, secciones: [] },
    { id: 9, nombre: "Social", plazoHoras: null, plazoFinDeMes: false, secciones: [] },
  ];
  const SECCION: Record<string, string> = {
    "Re: Caos en el callejón Knockturn": "Caos desatado",
    "Duelo amistoso en el patio": "Caos desatado",
    "Torneo de invierno: ronda 2": "Caos desatado",
  };

  const temas: Tema[] = pendientes.slice(0, 9).map((x, i) => ({
    id: i + 1,
    titulo: x.titulo,
    nombre: x.titulo,
    url: "#",
    foro: x.foro,
    seccion: SECCION[x.titulo] ?? (x.foro === HPH ? "Hogwarts" : "Altashel"),
    personaje: x.personaje,
    tipoId: tipos.find((t) => t.nombre === x.tipo)?.id ?? null,
    tipo: x.tipo,
    estado: "activo",
    clasificado: x.tipo !== null,
    plazoModo: "tipo",
    plazoHoras: null,
    venceEl: null,
    detectadoEn: x.creadoEn,
  }));
  // Temas donde lo último fue mi respuesta (sección "Ya respondiste")
  for (const x of pendientes.filter((y) => y.titulo === "Duelo 2" || y.titulo === "Escena 1")) {
    temas.push({ ...temas[0], id: x.id, titulo: x.titulo, nombre: x.titulo, foro: x.foro, personaje: x.personaje, tipo: x.tipo, detectadoEn: x.creadoEn });
  }
  temas.push({ ...temas[8], id: 99, titulo: "Prólogo: la llegada", nombre: "Prólogo: la llegada", foro: ESG, seccion: "Fichas", personaje: "Kael", tipoId: 9, tipo: "Social", estado: "archivado", clasificado: true });

  const respuestas = ["si", "si", "atrasado", "si", "si", "si", "no", "si", "si", "si", "si", "si", "si"] as const;
  const checkins: Checkin[] = respuestas.map((respuesta, i) => ({
    fecha: diaUsuario(new Date(t - (i + 1) * 24 * HORA)),
    respuesta,
    nota: null,
  }));

  const foros = [
    { id: 1, nombre: HPH, tipo: "smf" as const, urlFeed: "https://harrypotterhead.com/foro/index.php?action=.xml;type=atom;limit=255", revisadoEn: iso(-0.2) },
    { id: 2, nombre: ESG, tipo: "foroactivo" as const, urlFeed: "https://eternalspiritgods.foroactivo.com/rss" },
  ];
  const personajes = [
    { id: 1, nombre: "Kristina", foroId: 1 },
    { id: 2, nombre: "Nicholas", foroId: 1 },
    { id: 3, nombre: "Ulises", foroId: 1 },
  ];
  return { pendientes, temas, checkins, tipos, foros, personajes };
}
