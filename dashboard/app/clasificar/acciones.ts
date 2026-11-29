"use server";

import { revalidatePath } from "next/cache";
import { usuarioActual } from "@/lib/auth";
import { aplicarClasificacion } from "@/lib/clasificacion";
import { modoDemo } from "@/lib/demo";
import { finDelDia, type Plazo } from "@/lib/plazos";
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
    const r = await aplicarClasificacion(temaId, tipoId, nombre, plazo);
    revalidatePath("/clasificar");
    revalidatePath("/");
    return { ok: true, mensaje: `"${r.nombre}" clasificado como ${r.tipo}.` };
  } catch (e) {
    return { ok: false, mensaje: e instanceof Error ? e.message : "No se pudo guardar." };
  }
}
