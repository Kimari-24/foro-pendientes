"use server";

import { revalidatePath } from "next/cache";
import { usuarioActual } from "@/lib/auth";
import { aplicarClasificacion } from "@/lib/clasificacion";
import { modoDemo } from "@/lib/demo";
import { claveDeEnlace, foroDeEnlace, tituloDesdeUrl } from "@/lib/enlaces";
import { finDelDia, type Plazo } from "@/lib/plazos";
import { supabaseAdmin } from "@/lib/supabase-admin";
import type { PlazoModo } from "@/lib/tipos";

export interface Resultado {
  ok: boolean;
  mensaje: string;
}

const MODOS: PlazoModo[] = ["tipo", "horas", "fecha", "fin_de_mes", "sin_plazo"];

/** Confirma tipo, nombre y plazo de un tema, y recalcula su pendiente abierto desde la fecha del mensaje. */
export async function clasificarTema(_previo: Resultado | null, form: FormData): Promise<Resultado> {
  const usuario = await usuarioActual();
  if (!usuario) return { ok: false, mensaje: "Tu sesión expiró. Vuelve a entrar." };
  if (modoDemo()) return { ok: false, mensaje: "Modo demo: no se guarda nada." };

  const temaId = Number(form.get("tema_id"));
  const tipoId = Number(form.get("tipo_id"));
  const nombre = String(form.get("nombre") ?? "").trim();
  const enlace = String(form.get("enlace") ?? "").trim() || null;
  const modo = String(form.get("plazo_modo")) as PlazoModo;
  if (!Number.isInteger(temaId) || !Number.isInteger(tipoId) || tipoId <= 0) return { ok: false, mensaje: "Elige un tipo." };
  if (!nombre) return { ok: false, mensaje: "Escribe el nombre de la dinámica." };
  if (!MODOS.includes(modo)) return { ok: false, mensaje: "Elige un plazo." };

  const plazo: Plazo = { modo, horas: null, venceEl: null };
  if (modo === "horas") {
    const horas = Number(form.get("plazo_horas"));
    if (!Number.isInteger(horas) || horas <= 0 || horas > 24 * 120) return { ok: false, mensaje: "Las horas deben ser un número entero mayor que 0." };
    plazo.horas = horas;
  }
  if (modo === "fecha") {
    const dia = String(form.get("vence_el") ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return { ok: false, mensaje: "Elige la fecha de cierre." };
    plazo.venceEl = finDelDia(dia).toISOString();
  }

  try {
    const r = await aplicarClasificacion(temaId, tipoId, nombre, plazo, enlace);
    revalidatePath("/clasificar");
    revalidatePath("/");
    return { ok: true, mensaje: `“${r.nombre}” clasificado como ${r.tipo}.` };
  } catch (e) {
    return { ok: false, mensaje: e instanceof Error ? e.message : "No se pudo guardar." };
  }
}

/** Sigue a mano un tema donde ya te toca responder: queda en la bandeja con un pendiente abierto desde ahora. */
export async function agregarTemaAMano(_previo: Resultado | null, form: FormData): Promise<Resultado> {
  const usuario = await usuarioActual();
  if (!usuario) return { ok: false, mensaje: "Tu sesión expiró. Vuelve a entrar." };
  if (modoDemo()) return { ok: false, mensaje: "Modo demo: no se guarda nada." };

  const url = String(form.get("enlace") ?? "").trim();
  const personajeId = Number(form.get("personaje_id"));
  if (!url) return { ok: false, mensaje: "Pega el enlace del tema." };
  if (!Number.isInteger(personajeId) || personajeId <= 0) return { ok: false, mensaje: "Elige el personaje." };

  const sb = supabaseAdmin();
  const [{ data: foros }, { data: personaje }] = await Promise.all([
    sb.from("foro").select("id, nombre, tipo, url_feed"),
    sb.from("personaje").select("id, nombre, foro_id").eq("id", personajeId).maybeSingle(),
  ]);
  const lista = ((foros ?? []) as { id: number; nombre: string; tipo: "smf" | "foroactivo"; url_feed: string }[]).map((f) => ({
    id: f.id,
    nombre: f.nombre,
    tipo: f.tipo,
    urlFeed: f.url_feed,
  }));
  const foro = foroDeEnlace(lista, url);
  if (!foro) return { ok: false, mensaje: "Ese enlace no es de Harrypotterhead ni de Eternal Spirit Gods." };
  if (!personaje || personaje.foro_id !== foro.id) return { ok: false, mensaje: `Ese personaje no es de ${foro.nombre}.` };
  const clave = claveDeEnlace(foro, url);
  if (!clave) return { ok: false, mensaje: "Ese enlace no parece de un tema. Copia el enlace del tema o de un mensaje dentro de él." };

  const { data: existente } = await sb.from("tema").select("id, estado, titulo").eq("foro_id", foro.id).eq("clave", clave).maybeSingle();
  let temaId: number;
  let titulo: string;
  if (existente) {
    temaId = existente.id as number;
    titulo = existente.titulo as string;
    if (existente.estado !== "activo") await sb.from("tema").update({ estado: "activo" }).eq("id", temaId);
  } else {
    titulo = tituloDesdeUrl(url);
    const { data: nuevo, error } = await sb
      .from("tema")
      .insert({ foro_id: foro.id, clave, titulo, url, personaje_id: personajeId })
      .select("id")
      .single();
    if (error || !nuevo) return { ok: false, mensaje: `No se pudo guardar: ${error?.message ?? ""}` };
    temaId = nuevo.id as number;
  }

  const { data: abiertos } = await sb.from("pendiente").select("id").eq("tema_id", temaId).in("estado", ["abierto", "atrasado", "dormido"]);
  if (!abiertos?.length) {
    const { error } = await sb.from("pendiente").insert({ tema_id: temaId, titulo, creado_en: new Date().toISOString() });
    if (error) return { ok: false, mensaje: `Tema guardado, pero no su pendiente: ${error.message}` };
  }

  revalidatePath("/clasificar");
  revalidatePath("/");
  return { ok: true, mensaje: existente ? "Ese tema ya lo seguías; quedó con un pendiente abierto." : `Agregado. Ahora ponle tipo y plazo abajo.` };
}
