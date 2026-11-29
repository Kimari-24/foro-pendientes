/** Temas agregados a mano desde su enlace. Mismas reglas que el recolector en Python (feeds/smf.py, feeds/foroactivo.py). */

export interface ForoBasico {
  id: number;
  nombre: string;
  tipo: "smf" | "foroactivo";
  urlFeed: string;
  /** Última vez que el recolector leyó el foro. */
  revisadoEn?: string | null;
}

const host = (url: string): string => new URL(url).host.toLowerCase();

/** El foro registrado al que pertenece el enlace, o null. */
export function foroDeEnlace(foros: ForoBasico[], url: string): ForoBasico | null {
  let h: string;
  try {
    h = host(url);
  } catch {
    return null;
  }
  return foros.find((f) => host(f.urlFeed) === h) ?? null;
}

/** La misma clave de tema que da el feed, o null si el enlace no es de un tema. */
export function claveDeEnlace(foro: ForoBasico, url: string): string | null {
  if (foro.tipo === "foroactivo") return /\/t(\d+)(?:p\d+)?-/.exec(url)?.[1] ?? null;
  const clasico = /[?&;]topic=(\d+)/.exec(url);
  if (clasico) return clasico[1];
  const u = new URL(url);
  let ruta = u.pathname.includes("/msg") ? u.pathname.split("/msg")[0] : u.pathname;
  // Enlaces a otra página del tema o a lo nuevo: /tema/20/, /tema/new/
  ruta = ruta.replace(/\/+$/, "").replace(/\/(\d+|new)$/i, "");
  const clave = `${u.protocol}//${u.host}${ruta}`.replace(/\/+$/, "");
  // Un tema de SMF con URL amigable vive en /foro/<sección>/<tema>
  return ruta.split("/").filter(Boolean).length >= 3 ? clave : null;
}

/** Título aproximado sacado del enlace (sin tildes): se corrige al clasificar. */
export function tituloDesdeUrl(url: string): string {
  const partes = new URL(url).pathname.replace(/\/+$/, "").split("/");
  let ultimo = partes.at(-1) ?? "";
  if (ultimo.startsWith("msg")) ultimo = partes.at(-2) ?? "";
  ultimo = ultimo.replace(/^t\d+(?:p\d+)?-/, "").replace(/-\d+$/, "");
  const texto = ultimo.replaceAll("-", " ").trim();
  return texto ? texto[0].toUpperCase() + texto.slice(1) : url;
}
