const decimal = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 });

/** "en 5 h", "hace 2 d", "en 40 min". */
export function relativo(iso: string, ahora: Date): string {
  const ms = Date.parse(iso) - ahora.getTime();
  const abs = Math.abs(ms);
  const minutos = Math.round(abs / 60_000);
  const texto = minutos < 60 ? `${minutos} min` : abs < 48 * 3_600_000 ? `${Math.round(abs / 3_600_000)} h` : `${Math.round(abs / 86_400_000)} d`;
  return ms >= 0 ? `en ${texto}` : `hace ${texto}`;
}

/** Duración legible: "18 h", "2,5 d". */
export function duracion(horas: number): string {
  return horas < 48 ? `${Math.round(horas)} h` : `${decimal.format(horas / 24)} d`;
}

const nombreMes = new Intl.DateTimeFormat("es-CO", { month: "short", year: "numeric", timeZone: "UTC" });

/** "2026-11" -> "nov 2026". */
export function mesLegible(mes: string): string {
  return nombreMes.format(new Date(`${mes}-15T12:00:00Z`)).replace(".", "").replace(" de ", " ");
}

const diaCorto = new Intl.DateTimeFormat("es-CO", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** "2026-11-28" -> "sáb, 28 nov". */
export function diaLegible(dia: string): string {
  return diaCorto.format(new Date(`${dia}T12:00:00Z`)).replaceAll(".", "");
}
