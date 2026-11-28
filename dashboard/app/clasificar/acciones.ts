"use server";

import { revalidatePath } from "next/cache";
import { usuarioActual } from "@/lib/auth";
import { aTipo } from "@/lib/datos";
import { modoDemo } from "@/lib/demo";
import { finDelDia, vencimientoTema, type Plazo } from "@/lib/plazos";
import { supabaseAdmin } from "@/lib/supabase-admin";
import type { EstadoPendiente, PlazoModo } from "@/lib/tipos";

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

  const sb = supabaseAdmin();
  const { data: tipoFila, error: errTipo } = await sb.from("tipo_actividad").select("id, nombre, plazo_horas, plazo_fin_de_mes, secciones").eq("id", tipoId).single();
  if (errTipo || !tipoFila) return { ok: false, mensaje: "Ese tipo no existe." };
  const tipo = aTipo(tipoFila);

  const { error: errTema } = await sb
    .from("tema")
    .update({ tipo_id: tipoId, nombre, plazo_modo: modo, plazo_horas: plazo.horas, vence_el: plazo.venceEl, clasificado: true })
    .eq("id", temaId);
  if (errTema) return { ok: false, mensaje: `No se pudo guardar: ${errTema.message}` };

  // El pendiente sin cerrar del tema toma el nuevo plazo, contado desde el mensaje ajeno
  const { data: abiertos, error: errPend } = await sb.from("pendiente").select("id, creado_en, estado").eq("tema_id", temaId).in("estado", ["abierto", "atrasado", "dormido"]);
  if (errPend) return { ok: false, mensaje: `Tema guardado, pero no se pudo actualizar su pendiente: ${errPend.message}` };

  const ahora = Date.now();
  for (const p of abiertos as { id: number; creado_en: string; estado: EstadoPendiente }[]) {
    const vence = vencimientoTema(plazo, tipo, new Date(p.creado_en));
    const estado: EstadoPendiente = vence ? (vence.getTime() < ahora ? "atrasado" : "abierto") : p.estado === "atrasado" ? "abierto" : p.estado;
    const { error } = await sb
      .from("pendiente")
      .update({ tipo_id: tipoId, titulo: nombre, vence_en: vence?.toISOString() ?? null, estado })
      .eq("id", p.id);
    if (error) return { ok: false, mensaje: `Tema guardado, pero no su pendiente: ${error.message}` };
  }

  revalidatePath("/clasificar");
  revalidatePath("/");
  return { ok: true, mensaje: `"${nombre}" clasificado como ${tipo.nombre}.` };
}
