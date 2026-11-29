/** `/nuevo` del bot: pendiente manual, sin tema del foro. Función pura. */

import { finDeMes, finDelDia } from "./plazos";

export type Nuevo = { ok: true; titulo: string; venceEn: Date | null } | { ok: false; error: string };

export const AYUDA_NUEVO =
  "Escribe /nuevo y lo que tienes que hacer. Si tiene plazo, ponlo después de una barra.\n" +
  "Ejemplos:\n/nuevo Carta para Ulises | 48h\n/nuevo Ficha de evento | 3d\n/nuevo Dinámica de diciembre | 15/12\n/nuevo Resumen del mes | fin de mes";

const HORA = 3_600_000;

/** "/nuevo Título | 48h" -> título y vencimiento (hora de CDMX). */
export function interpretarNuevo(texto: string, ahora: Date): Nuevo {
  const cuerpo = texto.replace(/^\/nuevo(@\w+)?/i, "").trim();
  if (!cuerpo) return { ok: false, error: AYUDA_NUEVO };
  const [tituloCrudo, plazoCrudo] = cuerpo.split("|", 2).map((s) => s.trim());
  const titulo = tituloCrudo.slice(0, 200);
  if (!titulo) return { ok: false, error: AYUDA_NUEVO };
  if (!plazoCrudo) return { ok: true, titulo, venceEn: null };

  const plazo = plazoCrudo.toLowerCase();
  let m: RegExpExecArray | null;
  if ((m = /^(\d{1,4})\s*h(oras?)?$/.exec(plazo))) return { ok: true, titulo, venceEn: new Date(ahora.getTime() + Number(m[1]) * HORA) };
  if ((m = /^(\d{1,3})\s*d(i|í)?(as?)?$/.exec(plazo))) return { ok: true, titulo, venceEn: new Date(ahora.getTime() + Number(m[1]) * 24 * HORA) };
  if (/^fin de mes$/.test(plazo)) return { ok: true, titulo, venceEn: finDeMes(ahora) };
  if ((m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/.exec(plazo))) {
    const [d, mes] = [Number(m[1]), Number(m[2])];
    if (mes < 1 || mes > 12 || d < 1 || d > 31) return { ok: false, error: "Esa fecha no existe. Usa día/mes, por ejemplo 15/12." };
    const anioHoy = new Date(ahora.getTime() - 6 * HORA).getUTCFullYear();
    let anio = m[3] ? Number(m[3]) : anioHoy;
    const dia = (a: number) => `${a}-${String(mes).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    let vence = finDelDia(dia(anio));
    if (!m[3] && vence.getTime() < ahora.getTime()) vence = finDelDia(dia(++anio)); // 05/01 en diciembre = enero siguiente
    return { ok: true, titulo, venceEn: vence };
  }
  return { ok: false, error: `No entendí el plazo "${plazoCrudo}".\n\n${AYUDA_NUEVO}` };
}

const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** "sáb 29 nov, 3:05 p. m." en hora de CDMX (igual que el recolector). */
export function fechaLegible(fecha: Date): string {
  // Hora de CDMX; un cierre a las 00:00 se muestra como 11:59 p. m. del día anterior
  let l = new Date(fecha.getTime() - 6 * HORA);
  if (l.getUTCHours() === 0 && l.getUTCMinutes() === 0) l = new Date(l.getTime() - 60_000);
  const h = l.getUTCHours();
  return `${DIAS[l.getUTCDay()]} ${l.getUTCDate()} ${MESES[l.getUTCMonth()]}, ${h % 12 || 12}:${String(l.getUTCMinutes()).padStart(2, "0")} ${h < 12 ? "a. m." : "p. m."} (CDMX)`;
}
