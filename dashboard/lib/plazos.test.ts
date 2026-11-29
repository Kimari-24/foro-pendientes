import { describe, expect, it } from "vitest";
import { diaDeCierre, finDeMes, finDelDia, nombreSugerido, sugerirTipo, vencimientoTema } from "./plazos";
import type { TipoActividad } from "./tipos";

const tipo = (id: number, nombre: string, extra: Partial<TipoActividad> = {}): TipoActividad => ({
  id,
  nombre,
  plazoHoras: null,
  plazoFinDeMes: false,
  secciones: [],
  ...extra,
});
const DUELO = tipo(1, "Duelo", { plazoHoras: 48 });
const CORTA = tipo(2, "Dinámica corta", { plazoHoras: 72 });
const MENSUAL = tipo(3, "Dinámica mensual", { plazoFinDeMes: true });
const POCIONES = tipo(6, "Pociones", { secciones: ["Club de pociones"] });
const MT = tipo(10, "MT", { plazoFinDeMes: true });
const MISION = tipo(15, "Misión");
const ANTIGUA = tipo(19, "M. Antigua");
const CAZA = tipo(18, "Caza");
const MOD = tipo(11, "MOD");
const TIPOS = [DUELO, CORTA, MENSUAL, POCIONES, MT, MISION, ANTIGUA, CAZA, MOD];

const T0 = new Date("2026-11-20T15:00:00Z");

describe("plazos", () => {
  it("fin de mes en hora de CDMX", () => {
    expect(finDeMes(new Date("2026-12-01T03:00:00Z")).toISOString()).toBe("2026-12-01T06:00:00.000Z"); // 30 nov 9 p. m.
    expect(finDeMes(new Date("2026-12-15T12:00:00Z")).toISOString()).toBe("2027-01-01T06:00:00.000Z");
  });

  it("fin del día elegido", () => {
    expect(finDelDia("2026-12-15").toISOString()).toBe("2026-12-16T06:00:00.000Z");
    expect(diaDeCierre("2026-12-16T06:00:00.000Z")).toBe("2026-12-15");
  });

  it("fin de mes = el del mes en que empezó el tema", () => {
    const inicio = new Date("2026-11-03T18:00:00Z");
    const enDiciembre = new Date("2026-12-02T18:00:00Z");
    expect(vencimientoTema({ modo: "tipo", horas: null, venceEl: null }, MENSUAL, enDiciembre, inicio)?.toISOString()).toBe("2026-12-01T06:00:00.000Z");
    expect(vencimientoTema({ modo: "fin_de_mes", horas: null, venceEl: null }, DUELO, enDiciembre, inicio)?.toISOString()).toBe("2026-12-01T06:00:00.000Z");
  });

  it("cada modo", () => {
    const v = (modo: Parameters<typeof vencimientoTema>[0]["modo"], horas: number | null = null, venceEl: string | null = null, t = DUELO) =>
      vencimientoTema({ modo, horas, venceEl }, t, T0)?.toISOString() ?? null;
    expect(v("tipo")).toBe("2026-11-22T15:00:00.000Z");
    expect(v("tipo", null, null, MENSUAL)).toBe("2026-12-01T06:00:00.000Z");
    expect(v("tipo", null, null, POCIONES)).toBeNull();
    expect(v("horas", 10)).toBe("2026-11-21T01:00:00.000Z");
    expect(v("fecha", null, "2026-12-16T06:00:00.000Z")).toBe("2026-12-16T06:00:00.000Z");
    expect(v("fin_de_mes")).toBe("2026-12-01T06:00:00.000Z");
    expect(v("sin_plazo")).toBeNull();
  });
});

describe("sugerencias", () => {
  it("primero por palabra del título, sin importar tildes", () => {
    expect(sugerirTipo({ titulo: "Re: DUELO en el patio", seccion: "Caos desatado" }, TIPOS, []).tipoId).toBe(1);
    expect(sugerirTipo({ titulo: "Clase de pociones avanzadas", seccion: null }, TIPOS, []).tipoId).toBe(6);
    expect(sugerirTipo({ titulo: "Dinámica mensual de diciembre", seccion: null }, TIPOS, []).tipoId).toBe(3);
    expect(sugerirTipo({ titulo: "Evento de invierno", seccion: null }, TIPOS, []).tipoId).toBe(2);
    expect(sugerirTipo({ titulo: "[MT] La noche de las brujas", seccion: null }, TIPOS, []).tipoId).toBe(10);
    expect(sugerirTipo({ titulo: "Misión: el bosque prohibido", seccion: null }, TIPOS, []).tipoId).toBe(15);
    expect(sugerirTipo({ titulo: "[M. Antigua] El círculo", seccion: null }, TIPOS, []).tipoId).toBe(19);
    expect(sugerirTipo({ titulo: "Caza de dementores", seccion: null }, TIPOS, []).tipoId).toBe(18);
    expect(sugerirTipo({ titulo: "[MOD] Revisión de fichas", seccion: null }, TIPOS, []).tipoId).toBe(11);
    // "modo" no es MOD
    expect(sugerirTipo({ titulo: "En modo invierno", seccion: null }, TIPOS, []).tipoId).toBeNull();
  });

  it("luego aprende de lo que elegí en la misma sección", () => {
    const antes = [
      { seccion: "Caos desatado", tipoId: 2 },
      { seccion: "caos desatado", tipoId: 2 },
      { seccion: "Caos desatado", tipoId: 1 },
    ];
    const s = sugerirTipo({ titulo: "Callejón Knockturn", seccion: "Caos Desatado" }, TIPOS, antes);
    expect(s).toEqual({ tipoId: 2, motivo: "como 2 temas anteriores de esta sección" });
  });

  it("después la sección configurada, y si no, nada", () => {
    expect(sugerirTipo({ titulo: "Algo", seccion: "Club de pociones" }, TIPOS, []).tipoId).toBe(6);
    expect(sugerirTipo({ titulo: "Algo", seccion: "Ocio" }, TIPOS, []).tipoId).toBeNull();
  });

  it("nombre sin Re:", () => {
    expect(nombreSugerido("Re: Re:  El baile  de invierno ")).toBe("El baile de invierno");
  });
});
