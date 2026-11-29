/** Ciudad de México: UTC-6 todo el año (sin horario de verano desde 2022). */
const DESFASE_MS = 6 * 3_600_000;

/** Día calendario en CDMX, YYYY-MM-DD. */
export function diaLocal(fecha: Date): string {
  return new Date(fecha.getTime() - DESFASE_MS).toISOString().slice(0, 10);
}

/** Bogotá: UTC-5 todo el año. Tu hora, para el check-in y las notas (los plazos van en CDMX). */
const DESFASE_USUARIO_MS = 5 * 3_600_000;

/** Día calendario en tu hora (Bogotá), YYYY-MM-DD. */
export function diaUsuario(fecha: Date): string {
  return new Date(fecha.getTime() - DESFASE_USUARIO_MS).toISOString().slice(0, 10);
}

/** Mes calendario en CDMX, YYYY-MM. */
export function mesLocal(fecha: Date): string {
  return diaLocal(fecha).slice(0, 7);
}

/** Resta días a una fecha YYYY-MM-DD. */
export function restarDias(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

/** Resta meses a un mes YYYY-MM. */
export function restarMeses(mes: string, n: number): string {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 - n, 1));
  return d.toISOString().slice(0, 7);
}
