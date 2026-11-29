import { describe, expect, it } from "vitest";
import { claveDeEnlace, foroDeEnlace, tituloDesdeUrl, type ForoBasico } from "./enlaces";

const HPH: ForoBasico = { id: 1, nombre: "Harrypotterhead", tipo: "smf", urlFeed: "https://harrypotterhead.com/foro/index.php?action=.xml;type=atom;limit=255" };
const ESG: ForoBasico = { id: 2, nombre: "Eternal Spirit Gods", tipo: "foroactivo", urlFeed: "https://eternalspiritgods.foroactivo.com/rss" };
const TEMA = "https://harrypotterhead.com/foro/tramas/el-ultimo-juego-exclusivo-legiones";

describe("enlaces", () => {
  it("reconoce el foro por el dominio", () => {
    expect(foroDeEnlace([HPH, ESG], TEMA + "/")).toBe(HPH);
    expect(foroDeEnlace([HPH, ESG], "https://eternalspiritgods.foroactivo.com/t3019-x")).toBe(ESG);
    expect(foroDeEnlace([HPH, ESG], "https://otro.com/x")).toBeNull();
    expect(foroDeEnlace([HPH, ESG], "no es un enlace")).toBeNull();
  });

  it("da la misma clave que el feed (igual que en Python)", () => {
    expect(claveDeEnlace(HPH, TEMA + "/")).toBe(TEMA);
    expect(claveDeEnlace(HPH, TEMA + "/msg336552/#msg336552")).toBe(TEMA);
    expect(claveDeEnlace(HPH, "https://harrypotterhead.com/foro/index.php?topic=812.0")).toBe("812");
    expect(claveDeEnlace(HPH, TEMA + "/20/")).toBe(TEMA);
    expect(claveDeEnlace(HPH, TEMA + "/new/#new")).toBe(TEMA);
    expect(claveDeEnlace(HPH, "https://harrypotterhead.com/foro/")).toBeNull();
    expect(claveDeEnlace(ESG, "https://eternalspiritgods.foroactivo.com/t3019p10-no-quiero#30309")).toBe("3019");
    expect(claveDeEnlace(ESG, "https://eternalspiritgods.foroactivo.com/f5-asgard")).toBeNull();
  });

  it("título desde el enlace", () => {
    expect(tituloDesdeUrl("https://harrypotterhead.com/foro/gran-bretana/el-baile-de-invierno-62303/")).toBe("El baile de invierno");
    expect(tituloDesdeUrl(TEMA + "/msg1/#msg1")).toBe("El ultimo juego exclusivo legiones");
    expect(tituloDesdeUrl("https://eternalspiritgods.foroactivo.com/t3019p10-no-quiero-recordarte#30309")).toBe("No quiero recordarte");
  });
});
