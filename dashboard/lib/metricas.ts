/** Cálculos del dashboard: funciones puras, sin red ni base de datos. */

import { diaUsuario, mesLocal, restarDias, restarMeses } from "./fechas";
import type { Checkin, Pendiente, RespuestaCheckin } from "./tipos";

const HORA = 3_600_000;
const CERRADOS = new Set(["cerrado_a_tiempo", "cerrado_tarde"]);
const VENCIDOS = new Set(["atrasado", "cerrado_tarde"]);

export interface Resumen {
  porResponder: number;
  vencenPronto: number; // abiertos que vencen en las próximas 24 h
  atrasados: number;
  dormidos: number;
}

export function resumen(pendientes: Pendiente[], ahora: Date): Resumen {
  const t = ahora.getTime();
  return {
    porResponder: pendientes.filter((p) => p.estado === "abierto" || p.estado === "atrasado" || p.estado === "dormido").length,
    vencenPronto: pendientes.filter((p) => p.estado === "abierto" && venceEnMenosDe(p, t, 24)).length,
    atrasados: pendientes.filter((p) => p.estado === "atrasado").length,
    dormidos: pendientes.filter((p) => p.estado === "dormido").length,
  };
}

export function venceEnMenosDe(p: Pendiente, ahoraMs: number, horas: number): boolean {
  if (!p.venceEn) return false;
  const falta = new Date(p.venceEn).getTime() - ahoraMs;
  return falta >= 0 && falta <= horas * HORA;
}

const RANGO_ESTADO: Record<string, number> = { atrasado: 0, abierto: 1, dormido: 2 };

/** Lo que falta por responder: atrasados primero, luego por vencimiento (sin plazo al final), luego dormidos. */
export function porResponder(pendientes: Pendiente[]): Pendiente[] {
  return pendientes
    .filter((p) => p.estado in RANGO_ESTADO)
    .sort((a, b) => {
      const r = RANGO_ESTADO[a.estado] - RANGO_ESTADO[b.estado];
      if (r !== 0) return r;
      const va = a.venceEn ? Date.parse(a.venceEn) : Infinity;
      const vb = b.venceEn ? Date.parse(b.venceEn) : Infinity;
      return va !== vb ? va - vb : Date.parse(a.creadoEn) - Date.parse(b.creadoEn);
    });
}

/**
 * Temas activos donde lo último fue tu respuesta: el pendiente más reciente está cerrado
 * y no hay otro abierto. El más reciente primero.
 */
export function yaRespondidos(pendientes: Pendiente[], temasActivos: Set<number>): Pendiente[] {
  const ultimo = new Map<number, Pendiente>();
  for (const p of pendientes) {
    if (p.temaId === null || !temasActivos.has(p.temaId) || p.estado === "descartado") continue;
    const previo = ultimo.get(p.temaId);
    if (!previo || Date.parse(p.creadoEn) > Date.parse(previo.creadoEn)) ultimo.set(p.temaId, p);
  }
  return [...ultimo.values()]
    .filter((p) => CERRADOS.has(p.estado) && p.cerradoEn)
    .sort((a, b) => Date.parse(b.cerradoEn as string) - Date.parse(a.cerradoEn as string));
}

export interface ATiempo {
  porcentaje: number | null; // null si aún no hay ninguno con plazo resuelto
  aTiempo: number;
  total: number;
}

/** Porcentaje a tiempo entre los pendientes con plazo ya resueltos o vencidos. `desde` filtra por fecha de vencimiento. */
export function aTiempo(pendientes: Pendiente[], desde?: Date): ATiempo {
  const cuentan = pendientes.filter(
    (p) =>
      p.conPlazo &&
      (p.estado === "cerrado_a_tiempo" || VENCIDOS.has(p.estado)) &&
      (!desde || (p.venceEn !== null && Date.parse(p.venceEn) >= desde.getTime())),
  );
  const bien = cuentan.filter((p) => p.estado === "cerrado_a_tiempo").length;
  return {
    porcentaje: cuentan.length ? Math.round((bien / cuentan.length) * 100) : null,
    aTiempo: bien,
    total: cuentan.length,
  };
}

export interface VencidosMes {
  mes: string; // YYYY-MM
  cantidad: number;
}

/** Vencidos (atrasados o cerrados tarde) por mes de vencimiento, los últimos `meses` meses incluido el actual. Solo meses con alguno. */
export function vencidosPorMes(pendientes: Pendiente[], ahora: Date, meses = 6): VencidosMes[] {
  const actual = mesLocal(ahora);
  const cuenta = new Map<string, number>();
  for (let i = meses - 1; i >= 0; i--) cuenta.set(restarMeses(actual, i), 0);
  for (const p of pendientes) {
    if (!VENCIDOS.has(p.estado) || !p.venceEn) continue;
    const mes = mesLocal(new Date(p.venceEn));
    if (cuenta.has(mes)) cuenta.set(mes, (cuenta.get(mes) ?? 0) + 1);
  }
  return [...cuenta].filter(([, cantidad]) => cantidad > 0).map(([mes, cantidad]) => ({ mes, cantidad }));
}

export interface RespuestaPersonaje {
  personaje: string;
  foro: string;
  respondidos: number;
  promedioHoras: number;
}

/** Tiempo promedio desde el mensaje ajeno hasta mi respuesta, por personaje. Más lento primero. */
export function respuestaPorPersonaje(pendientes: Pendiente[]): RespuestaPersonaje[] {
  const grupos = new Map<string, { personaje: string; foro: string; horas: number[] }>();
  for (const p of pendientes) {
    if (!CERRADOS.has(p.estado) || !p.cerradoEn || !p.personaje) continue;
    const clave = `${p.foro}\u0000${p.personaje}`;
    const g = grupos.get(clave) ?? { personaje: p.personaje, foro: p.foro, horas: [] };
    g.horas.push((Date.parse(p.cerradoEn) - Date.parse(p.creadoEn)) / HORA);
    grupos.set(clave, g);
  }
  return [...grupos.values()]
    .map((g) => ({
      personaje: g.personaje,
      foro: g.foro,
      respondidos: g.horas.length,
      promedioHoras: g.horas.reduce((a, b) => a + b, 0) / g.horas.length,
    }))
    .sort((a, b) => b.promedioHoras - a.promedioHoras);
}

/** Promedio general de respuesta en horas, o null si no hay cerrados. */
export function respuestaPromedio(pendientes: Pendiente[]): number | null {
  const horas = pendientes
    .filter((p) => CERRADOS.has(p.estado) && p.cerradoEn)
    .map((p) => (Date.parse(p.cerradoEn as string) - Date.parse(p.creadoEn)) / HORA);
  return horas.length ? horas.reduce((a, b) => a + b, 0) / horas.length : null;
}

/**
 * Días seguidos respondiendo "sí" al check-in. Si hoy aún no hay respuesta
 * (llega a las 9 p. m.), la racha se cuenta desde ayer.
 */
export function rachaCheckin(checkins: Checkin[], ahora: Date): number {
  const porDia = new Map(checkins.map((c) => [c.fecha, c.respuesta]));
  let dia = diaUsuario(ahora);
  if (!porDia.has(dia)) dia = restarDias(dia, 1);
  let racha = 0;
  while (porDia.get(dia) === "si") {
    racha++;
    dia = restarDias(dia, 1);
  }
  return racha;
}

export interface DiaCheckin {
  fecha: string;
  respuesta: RespuestaCheckin | null;
  hoy: boolean;
}

/** Los últimos `n` días (el más antiguo primero) con su respuesta, o null si no respondí. */
export function ultimosDias(checkins: Checkin[], ahora: Date, n = 14): DiaCheckin[] {
  const porDia = new Map(checkins.map((c) => [c.fecha, c.respuesta]));
  const hoy = diaUsuario(ahora);
  return Array.from({ length: n }, (_, i) => {
    const fecha = restarDias(hoy, n - 1 - i);
    return { fecha, respuesta: porDia.get(fecha) ?? null, hoy: fecha === hoy };
  });
}
