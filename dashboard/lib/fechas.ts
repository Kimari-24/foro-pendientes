/** Colombia está en UTC-5 todo el año (sin horario de verano). */
const DESFASE_MS = 5 * 3_600_000;

/** Día calendario en Colombia, YYYY-MM-DD. */
export function diaBogota(fecha: Date): string {
  return new Date(fecha.getTime() - DESFASE_MS).toISOString().slice(0, 10);
}

/** Mes calendario en Colombia, YYYY-MM. */
export function mesBogota(fecha: Date): string {
  return diaBogota(fecha).slice(0, 7);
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
