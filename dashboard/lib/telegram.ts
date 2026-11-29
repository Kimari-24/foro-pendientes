import "server-only";

/** Llama a la API de bots. Los errores nunca incluyen la URL (lleva el token). */
export async function telegram(metodo: string, datos: Record<string, unknown>): Promise<unknown> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("Falta TELEGRAM_BOT_TOKEN");
  const r = await fetch(`https://api.telegram.org/bot${token}/${metodo}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(datos),
    signal: AbortSignal.timeout(8_000),
  }).catch(() => null);
  if (!r) throw new Error(`${metodo}: sin respuesta`);
  const cuerpo = (await r.json().catch(() => ({}))) as { ok?: boolean; result?: unknown; description?: string };
  if (!cuerpo.ok) throw new Error(`${metodo}: ${r.status} ${cuerpo.description ?? ""}`);
  return cuerpo.result;
}

const escapar = (s: string): string => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export { escapar };
