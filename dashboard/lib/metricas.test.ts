import { describe, expect, it } from "vitest";
import { diaUsuario } from "./fechas";
import { relativo } from "./formato";
import { aTiempo, porResponder, rachaCheckin, respuestaPorPersonaje, resumen, ultimosDias, vencidosPorMes, yaRespondidos } from "./metricas";
import type { Checkin, Pendiente } from "./tipos";

const AHORA = new Date("2026-11-28T23:00:00Z"); // 5 p. m. en CDMX
const h = (horas: number): string => new Date(AHORA.getTime() + horas * 3_600_000).toISOString();

function p(parcial: Partial<Pendiente>): Pendiente {
  return {
    id: Math.random(),
    temaId: null,
    titulo: "t",
    url: null,
    foro: "F",
    personaje: "A",
    tipo: "Duelo",
    conPlazo: true,
    sinClasificar: false,
    manual: false,
    creadoEn: h(-10),
    venceEn: h(38),
    cerradoEn: null,
    estado: "abierto",
    ...parcial,
  };
}

describe("resumen y orden", () => {
  const lista = [
    p({ id: 1, venceEn: h(30) }),
    p({ id: 2, venceEn: h(5) }),
    p({ id: 3, estado: "atrasado", venceEn: h(-2) }),
    p({ id: 4, estado: "dormido", venceEn: null, conPlazo: false }),
    p({ id: 5, venceEn: null, conPlazo: false }),
    p({ id: 6, estado: "cerrado_a_tiempo" }),
  ];

  it("cuenta por responder, próximos a vencer, atrasados y dormidos", () => {
    expect(resumen(lista, AHORA)).toEqual({ porResponder: 5, vencenPronto: 1, atrasados: 1, dormidos: 1 });
  });

  it("ordena atrasados, luego por vencimiento (sin plazo al final) y dormidos", () => {
    expect(porResponder(lista).map((x) => x.id)).toEqual([3, 2, 1, 5, 4]);
  });
});

describe("aTiempo", () => {
  it("solo cuenta pendientes con plazo resueltos o vencidos", () => {
    const r = aTiempo([
      p({ estado: "cerrado_a_tiempo" }),
      p({ estado: "cerrado_a_tiempo" }),
      p({ estado: "cerrado_tarde" }),
      p({ estado: "atrasado" }),
      p({ estado: "abierto" }),
      p({ estado: "cerrado_a_tiempo", conPlazo: false }),
    ]);
    expect(r).toEqual({ porcentaje: 50, aTiempo: 2, total: 4 });
  });

  it("devuelve null sin datos", () => {
    expect(aTiempo([]).porcentaje).toBeNull();
  });
});

describe("vencidosPorMes", () => {
  it("agrupa por mes de vencimiento en hora de CDMX, sin meses vacíos", () => {
    const meses = vencidosPorMes(
      [
        p({ estado: "cerrado_tarde", venceEn: "2026-11-01T03:00:00Z" }), // 31 oct 10 p. m. en CDMX
        p({ estado: "atrasado", venceEn: "2026-11-20T15:00:00Z" }),
        p({ estado: "cerrado_a_tiempo", venceEn: "2026-11-20T15:00:00Z" }),
      ],
      AHORA,
      3,
    );
    expect(meses).toEqual([
      { mes: "2026-10", cantidad: 1 },
      { mes: "2026-11", cantidad: 1 },
    ]);
  });
});

describe("yaRespondidos", () => {
  it("temas activos donde lo último fue mi respuesta", () => {
    const r = yaRespondidos(
      [
        p({ id: 1, temaId: 1, estado: "cerrado_a_tiempo", creadoEn: h(-30), cerradoEn: h(-2) }),
        p({ id: 2, temaId: 2, estado: "cerrado_a_tiempo", creadoEn: h(-30), cerradoEn: h(-20) }),
        p({ id: 3, temaId: 2, estado: "abierto", creadoEn: h(-5) }), // me volvieron a escribir
        p({ id: 4, temaId: 3, estado: "cerrado_tarde", creadoEn: h(-30), cerradoEn: h(-1) }), // archivado
        p({ id: 5, temaId: 4, estado: "descartado", creadoEn: h(-30), cerradoEn: h(-1) }),
        p({ id: 6, temaId: 5, estado: "cerrado_tarde", creadoEn: h(-30), cerradoEn: h(-1) }),
      ],
      new Set([1, 2, 4, 5]),
    );
    expect(r.map((x) => x.id)).toEqual([6, 1]);
  });
});

describe("respuestaPorPersonaje", () => {
  it("promedia horas entre el mensaje ajeno y mi respuesta", () => {
    const r = respuestaPorPersonaje([
      p({ personaje: "A", estado: "cerrado_a_tiempo", creadoEn: h(-20), cerradoEn: h(-10) }),
      p({ personaje: "A", estado: "cerrado_tarde", creadoEn: h(-40), cerradoEn: h(-10) }),
      p({ personaje: "B", estado: "cerrado_a_tiempo", creadoEn: h(-5), cerradoEn: h(-4) }),
      p({ personaje: "B", estado: "abierto" }),
    ]);
    expect(r).toEqual([
      { personaje: "A", foro: "F", respondidos: 2, promedioHoras: 20 },
      { personaje: "B", foro: "F", respondidos: 1, promedioHoras: 1 },
    ]);
  });
});

describe("check-in", () => {
  const hoy = diaUsuario(AHORA);
  const c = (fecha: string, respuesta: Checkin["respuesta"]): Checkin => ({ fecha, respuesta, nota: null });

  it("la racha empieza ayer si hoy aún no hay respuesta", () => {
    expect(hoy).toBe("2026-11-28");
    expect(rachaCheckin([c("2026-11-27", "si"), c("2026-11-26", "si"), c("2026-11-25", "no")], AHORA)).toBe(2);
  });

  it("una respuesta distinta de sí hoy corta la racha", () => {
    expect(rachaCheckin([c("2026-11-28", "atrasado"), c("2026-11-27", "si")], AHORA)).toBe(0);
  });

  it("últimos días con huecos y hoy marcado", () => {
    const d = ultimosDias([c("2026-11-27", "si")], AHORA, 3);
    expect(d).toEqual([
      { fecha: "2026-11-26", respuesta: null, hoy: false },
      { fecha: "2026-11-27", respuesta: "si", hoy: false },
      { fecha: "2026-11-28", respuesta: null, hoy: true },
    ]);
  });
});

describe("formato", () => {
  it("tiempo relativo", () => {
    expect(relativo(h(5), AHORA)).toBe("en 5 h");
    expect(relativo(h(-72), AHORA)).toBe("hace 3 d");
    expect(relativo(h(0.5), AHORA)).toBe("en 30 min");
  });
});
