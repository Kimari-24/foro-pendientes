import { describe, expect, it } from "vitest";
import { fechaLegible, interpretarNuevo } from "./nuevo";

const AHORA = new Date("2026-11-28T23:00:00Z"); // 5 p. m. en CDMX

const vence = (texto: string) => {
  const r = interpretarNuevo(texto, AHORA);
  return r.ok ? [r.titulo, r.venceEn?.toISOString() ?? null] : ["ERROR", r.error.slice(0, 20)];
};

describe("/nuevo", () => {
  it("sin plazo", () => expect(vence("/nuevo Carta para Ulises")).toEqual(["Carta para Ulises", null]));
  it("horas y días", () => {
    expect(vence("/nuevo Carta | 48h")).toEqual(["Carta", "2026-11-30T23:00:00.000Z"]);
    expect(vence("/nuevo Carta | 3 días")).toEqual(["Carta", "2026-12-01T23:00:00.000Z"]);
  });
  it("fecha: fin de ese día; si ya pasó, el año siguiente", () => {
    expect(vence("/nuevo Dinámica | 15/12")).toEqual(["Dinámica", "2026-12-16T06:00:00.000Z"]);
    expect(vence("/nuevo Dinámica | 5/1")).toEqual(["Dinámica", "2027-01-06T06:00:00.000Z"]);
  });
  it("fin de mes", () => expect(vence("/nuevo Resumen | fin de mes")).toEqual(["Resumen", "2026-12-01T06:00:00.000Z"]));
  it("errores con ayuda", () => {
    expect(vence("/nuevo")[0]).toBe("ERROR");
    expect(vence("/nuevo X | mañana")[1]).toContain("No entendí");
    expect(vence("/nuevo X | 31/13")[1]).toContain("no existe");
  });
  it("comando con nombre del bot", () => expect(vence("/nuevo@Foro_reminder_bot Algo")).toEqual(["Algo", null]));
  it("fecha legible", () => expect(fechaLegible(new Date("2026-11-29T03:05:00Z"))).toBe("sáb 28 nov, 9:05 p. m. (CDMX)"));
  it("fin de mes se lee como el último día", () => expect(fechaLegible(new Date("2026-12-01T06:00:00Z"))).toBe("lun 30 nov, 11:59 p. m. (CDMX)"));
});
