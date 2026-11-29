import { timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { aplicarClasificacion } from "@/lib/clasificacion";
import { diaUsuario } from "@/lib/fechas";
import { fechaLegible, interpretarNuevo } from "@/lib/nuevo";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { escapar, telegram } from "@/lib/telegram";

/**
 * Webhook del bot: Telegram llama aquí al instante cuando toco un botón o escribo.
 * Mismos botones que crea el recolector en Python:
 *   c:<tema_id>:<tipo_id>                 clasificar con el plazo del tipo
 *   k:<YYYY-MM-DD>:<si|no|atrasado>       responder el check-in
 * Solo acepta peticiones con la cabecera secreta y del chat configurado.
 */

const RESPUESTAS = { si: "Sí", no: "No", atrasado: "Atrasado" } as const;
type Respuesta = keyof typeof RESPUESTAS;

interface Chat {
  id: number;
}
interface Mensaje {
  message_id: number;
  chat: Chat;
  text?: string;
}
interface UpdateTelegram {
  update_id: number;
  message?: Mensaje;
  callback_query?: { id: string; data?: string; message?: Mensaje };
}

function secretoValido(recibido: string | null): boolean {
  const esperado = process.env.TELEGRAM_WEBHOOK_SECRET ?? "";
  if (!esperado || !recibido) return false;
  const a = Buffer.from(recibido);
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request): Promise<Response> {
  if (!secretoValido(request.headers.get("x-telegram-bot-api-secret-token"))) return new Response(null, { status: 401 });
  const miChat = Number(process.env.TELEGRAM_CHAT_ID);
  const u = (await request.json().catch(() => null)) as UpdateTelegram | null;
  if (!u) return new Response(null, { status: 400 });

  try {
    if (u.callback_query) await atenderBoton(u.callback_query, miChat);
    else if (u.message && u.message.chat.id === miChat) await atenderMensaje(u.message);
  } catch (e) {
    console.error("telegram:", e instanceof Error ? e.message : e);
  }
  // Siempre 200: si no, Telegram reintenta el mismo update una y otra vez
  return Response.json({ ok: true });
}

async function atenderBoton(cb: NonNullable<UpdateTelegram["callback_query"]>, miChat: number): Promise<void> {
  const msg = cb.message;
  if (!msg || msg.chat.id !== miChat) return;
  const datos = cb.data ?? "";
  let aviso = "";
  let texto = "";

  const c = /^c:(\d+):(\d+)$/.exec(datos);
  const k = /^k:(\d{4}-\d{2}-\d{2}):(si|no|atrasado)$/.exec(datos);
  const h = /^h:(\d+)$/.exec(datos);
  if (h) {
    const sb = supabaseAdmin();
    const { data: p } = await sb.from("pendiente").select("titulo, vence_en, estado").eq("id", Number(h[1])).maybeSingle();
    if (!p) throw new Error("pendiente no encontrado");
    if (["abierto", "atrasado", "dormido"].includes(p.estado as string)) {
      const ahora = new Date();
      const tarde = p.vence_en !== null && new Date(p.vence_en as string).getTime() < ahora.getTime();
      const { error } = await sb
        .from("pendiente")
        .update({ cerrado_en: ahora.toISOString(), estado: tarde ? "cerrado_tarde" : "cerrado_a_tiempo" })
        .eq("id", Number(h[1]));
      if (error) throw new Error(error.message);
    }
    aviso = "Hecho";
    texto = `<b>${escapar(p.titulo as string)}</b>: hecho.`;
    revalidatePath("/");
  } else if (c) {
    const { data: tema } = await supabaseAdmin().from("tema").select("clasificado, nombre, titulo").eq("id", Number(c[1])).maybeSingle();
    if (tema?.clasificado) {
      // Botón de un aviso viejo: no pisar lo que ya se confirmó (quizá con otro plazo)
      await telegram("answerCallbackQuery", { callback_query_id: cb.id, text: "Ya estaba clasificado" });
      return;
    }
    const r = await aplicarClasificacion(Number(c[1]), Number(c[2]), null, { modo: "tipo", horas: null, venceEl: null });
    aviso = `Guardado: ${r.tipo}`;
    texto = `<b>${escapar(r.nombre)}</b> clasificado como ${escapar(r.tipo)}.\nSi el plazo o el nombre son otros, cámbialos en Por clasificar.`;
    revalidatePath("/clasificar");
    revalidatePath("/");
  } else if (k) {
    const [fecha, respuesta] = [k[1], k[2] as Respuesta];
    const { error } = await supabaseAdmin().from("checkin").upsert({ fecha, respuesta }, { onConflict: "fecha" });
    if (error) throw new Error(error.message);
    aviso = `Guardado: ${RESPUESTAS[respuesta]}`;
    texto = `Check-in del ${fecha}: <b>${RESPUESTAS[respuesta]}</b>.\nSi quieres dejar una nota de hoy, escríbela aquí.`;
    revalidatePath("/metricas");
  } else {
    await telegram("answerCallbackQuery", { callback_query_id: cb.id });
    return;
  }

  await telegram("answerCallbackQuery", { callback_query_id: cb.id, text: aviso });
  await telegram("editMessageText", { chat_id: miChat, message_id: msg.message_id, text: texto, parse_mode: "HTML", link_preview_options: { is_disabled: true } });
}

async function atenderMensaje(msg: Mensaje): Promise<void> {
  const texto = (msg.text ?? "").trim();
  const enviar = (t: string) => telegram("sendMessage", { chat_id: msg.chat.id, text: t });
  if (texto.startsWith("/start")) {
    await enviar("Hola. Por aquí te van a llegar los avisos de tus foros y el check-in de las 9 p. m.");
    return;
  }
  if (/^\/nuevo\b/i.test(texto)) {
    const r = interpretarNuevo(texto, new Date());
    if (!r.ok) {
      await enviar(r.error);
      return;
    }
    const sb = supabaseAdmin();
    const { data: nuevo, error } = await sb
      .from("pendiente")
      .insert({ titulo: r.titulo, creado_en: new Date().toISOString(), vence_en: r.venceEn?.toISOString() ?? null })
      .select("id")
      .single();
    if (error || !nuevo) throw new Error(error?.message ?? "sin id");
    // Este mensaje ya es el aviso de "nuevo": que el recolector no lo repita
    await sb.from("aviso").insert({ pendiente_id: nuevo.id, clave: "nuevo" });
    revalidatePath("/");
    await telegram("sendMessage", {
      chat_id: msg.chat.id,
      text: `Anotado: ${r.titulo}. ${r.venceEn ? `Vence el ${fechaLegible(r.venceEn)}.` : "Sin plazo."}`,
      reply_markup: { inline_keyboard: [[{ text: "Ya lo hice", callback_data: `h:${nuevo.id}` }]] },
    });
    return;
  }
  if (!texto || texto.startsWith("/")) return;

  // Una nota escrita hasta las 6 a. m. va al check-in de la noche anterior
  const fecha = diaUsuario(new Date(Date.now() - 6 * 3_600_000));
  const sb = supabaseAdmin();
  const { data } = await sb.from("checkin").select("fecha").eq("fecha", fecha).maybeSingle();
  if (!data) {
    await enviar("Primero responde el check-in de hoy y después me mandas la nota.");
    return;
  }
  const { error } = await sb.from("checkin").update({ nota: texto.slice(0, 1000) }).eq("fecha", fecha);
  if (error) throw new Error(error.message);
  await enviar(`Nota guardada en el check-in del ${fecha}.`);
}
