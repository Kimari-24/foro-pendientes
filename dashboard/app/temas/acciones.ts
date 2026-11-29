"use server";

import { revalidatePath } from "next/cache";
import { usuarioActual } from "@/lib/auth";
import { modoDemo } from "@/lib/demo";
import { supabaseAdmin } from "@/lib/supabase-admin";

const SIN_CERRAR = ["abierto", "atrasado", "dormido"];

async function permitido(): Promise<boolean> {
  return (await usuarioActual()) !== null && !modoDemo();
}

function refrescar(): void {
  revalidatePath("/");
  revalidatePath("/temas");
  revalidatePath("/clasificar");
  revalidatePath("/metricas");
}

/** Archivar = el tema terminó: su pendiente sin cerrar pasa a "descartado". Reactivar lo vuelve a seguir. */
export async function archivarTema(temaId: number, archivar: boolean): Promise<void> {
  if (!(await permitido())) return;
  const sb = supabaseAdmin();
  const { error } = await sb
    .from("tema")
    .update({ estado: archivar ? "archivado" : "activo" })
    .eq("id", temaId);
  if (error) throw new Error(error.message);
  if (archivar) {
    const { error: e } = await sb.from("pendiente").update({ estado: "descartado" }).eq("tema_id", temaId).in("estado", SIN_CERRAR);
    if (e) throw new Error(e.message);
  }
  refrescar();
}

/**
 * Cierra un pendiente a mano: los anotados con /nuevo (no hay mensaje del foro que los cierre)
 * y los de temas cuya respuesta el recolector no ve (un mensaje que ya no está en el feed).
 */
export async function marcarHecho(pendienteId: number): Promise<void> {
  if (!(await permitido())) return;
  const sb = supabaseAdmin();
  const { data: p } = await sb.from("pendiente").select("vence_en, estado").eq("id", pendienteId).maybeSingle();
  if (!p || !SIN_CERRAR.includes(p.estado as string)) return;
  const ahora = new Date();
  const tarde = p.vence_en !== null && new Date(p.vence_en as string).getTime() < ahora.getTime();
  const { error } = await sb
    .from("pendiente")
    .update({ cerrado_en: ahora.toISOString(), estado: tarde ? "cerrado_tarde" : "cerrado_a_tiempo" })
    .eq("id", pendienteId);
  if (error) throw new Error(error.message);
  refrescar();
}
