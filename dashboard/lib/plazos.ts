/** Plazos y sugerencias de clasificación. Funciones puras (mismas reglas que el recolector en Python). */

import type { PlazoModo, Tema, TipoActividad } from "./tipos";

const HORA = 3_600_000;
const DESFASE = 6 * HORA; // Ciudad de México: UTC-6 todo el año

/** Último instante del mes en CDMX (= 00:00 del día 1 siguiente, hora local). */
export function finDeMes(desde: Date): Date {
  const local = new Date(desde.getTime() - DESFASE);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + 1, 1) + DESFASE);
}

/** "2026-12-15" -> fin de ese día en CDMX (00:00 del 16 en hora local). */
export function finDelDia(dia: string): Date {
  const [a, m, d] = dia.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + 1) + DESFASE);
}

/** Inverso de finDelDia: el día (YYYY-MM-DD) que se eligió como fecha de cierre. */
export function diaDeCierre(venceEl: string): string {
  return new Date(new Date(venceEl).getTime() - DESFASE - 1).toISOString().slice(0, 10);
}

export interface Plazo {
  modo: PlazoModo;
  horas: number | null;
  venceEl: string | null;
}

/** `inicio`: cuándo empezó el tema. "Fin de mes" es el del mes en que empezó (una MT de noviembre vence el 30 de noviembre). */
export function vencimientoTema(plazo: Plazo, tipo: TipoActividad | null, desde: Date, inicio: Date | null = null): Date | null {
  switch (plazo.modo) {
    case "horas":
      return plazo.horas ? new Date(desde.getTime() + plazo.horas * HORA) : null;
    case "fecha":
      return plazo.venceEl ? new Date(plazo.venceEl) : null;
    case "fin_de_mes":
      return finDeMes(inicio ?? desde);
    case "sin_plazo":
      return null;
    case "tipo":
      if (!tipo) return null;
      if (tipo.plazoHoras !== null) return new Date(desde.getTime() + tipo.plazoHoras * HORA);
      return tipo.plazoFinDeMes ? finDeMes(inicio ?? desde) : null;
  }
}

/** "48 h", "fin de mes", "sin plazo". */
export function describirPlazoTipo(tipo: TipoActividad | null): string {
  if (!tipo) return "sin plazo";
  if (tipo.plazoHoras !== null) return `${tipo.plazoHoras} h`;
  return tipo.plazoFinDeMes ? "fin de mes" : "sin plazo";
}

const sinTildes = (s: string): string =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();

/** Palabra en el título -> comienzo del nombre del tipo. Lo más específico primero. */
const PALABRAS: [RegExp, string][] = [
  [/\bduel/, "duelo"],
  [/\bpocion/, "pociones"],
  [/\bmod\b/, "mod"],
  [/\bitem/, "item"],
  [/\bnimbus\b/, "nimbus"],
  [/\bluchas?\b/, "lucha"],
  [/\bsituacion/, "situacion"],
  [/\bmision/, "mision"],
  [/\britual/, "ritual"],
  [/\bcads\b/, "cads"],
  [/\bcaza\b/, "caza"],
  [/\b(m\.? ?antigua|magia antigua)/, "m. antigua"],
  [/\bclase\b/, "clase"],
  [/\bministerio\b/, "ministerio"],
  [/\bcaminante/, "caminante"],
  [/\bnarrad/, "narrada"],
  [/\bmt\b/, "mt"],
  [/\bmensual\b/, "dinamica mensual"],
  [/\b(dinamica|evento|torneo)\b/, "dinamica corta"],
];

export interface Sugerencia {
  tipoId: number | null;
  motivo: string;
}

/**
 * Tipo sugerido para un tema nuevo, en este orden:
 * 1. una palabra del título ("Duelo …", "Clase de …");
 * 2. lo que más he elegido antes para temas de la misma sección;
 * 3. el tipo que tenga esa sección configurada.
 */
export function sugerirTipo(tema: Pick<Tema, "titulo" | "seccion">, tipos: TipoActividad[], clasificados: Pick<Tema, "seccion" | "tipoId">[]): Sugerencia {
  const titulo = sinTildes(tema.titulo);
  for (const [patron, inicio] of PALABRAS) {
    if (!patron.test(titulo)) continue;
    const tipo = tipos.find((t) => sinTildes(t.nombre).startsWith(inicio));
    if (tipo) return { tipoId: tipo.id, motivo: "por el título" };
  }

  const seccion = tema.seccion ? sinTildes(tema.seccion) : null;
  if (seccion) {
    const cuenta = new Map<number, number>();
    for (const c of clasificados) {
      if (c.tipoId !== null && c.seccion && sinTildes(c.seccion) === seccion) cuenta.set(c.tipoId, (cuenta.get(c.tipoId) ?? 0) + 1);
    }
    const [masComun] = [...cuenta].sort((a, b) => b[1] - a[1]);
    if (masComun) return { tipoId: masComun[0], motivo: `como ${masComun[1] === 1 ? "el tema anterior" : `${masComun[1]} temas anteriores`} de esta sección` };

    const configurado = tipos.find((t) => t.secciones.some((s) => sinTildes(s) === seccion));
    if (configurado) return { tipoId: configurado.id, motivo: "por la sección" };
  }
  return { tipoId: null, motivo: "" };
}

/** Nombre propuesto para la dinámica: el título sin "Re:" ni espacios de más. */
export function nombreSugerido(titulo: string): string {
  return titulo.replace(/^(re:\s*)+/i, "").replace(/\s+/g, " ").trim();
}
