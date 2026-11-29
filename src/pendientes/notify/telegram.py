"""Cliente mínimo de la API de bots de Telegram.

Los errores nunca incluyen la URL: lleva el token del bot.
"""

from __future__ import annotations

import os
from collections.abc import Mapping
from typing import Any

import httpx

from pendientes.domain.bot import Teclado


class ErrorTelegram(RuntimeError):
    pass


class Telegram:
    def __init__(self, token: str, chat_id: int, *, cliente: httpx.Client | None = None) -> None:
        self.chat_id = chat_id
        self._c = cliente or httpx.Client(
            base_url=f"https://api.telegram.org/bot{token}", timeout=20.0
        )

    @classmethod
    def desde_entorno(cls) -> Telegram | None:
        """None si el bot aún no está configurado (el resto del programa sigue igual)."""
        token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
        chat = os.environ.get("TELEGRAM_CHAT_ID", "").strip()
        if not token or not chat:
            return None
        return cls(token, int(chat))

    def _llamar(self, metodo: str, datos: Mapping[str, Any]) -> Any:
        try:
            r = self._c.post(f"/{metodo}", json=dict(datos))
        except httpx.HTTPError as e:  # sin la URL (lleva el token)
            raise ErrorTelegram(f"{metodo}: {type(e).__name__}") from None
        es_json = r.headers.get("content-type", "").startswith("application/json")
        cuerpo = r.json() if es_json else {}
        if not cuerpo.get("ok"):
            raise ErrorTelegram(f"{metodo}: {r.status_code} {cuerpo.get('description', '')}")
        return cuerpo["result"]

    def enviar(self, texto: str, teclado: Teclado | None = None) -> int:
        datos: dict[str, Any] = {
            "chat_id": self.chat_id,
            "text": texto,
            "parse_mode": "HTML",
            "link_preview_options": {"is_disabled": True},
        }
        if teclado:
            datos["reply_markup"] = {"inline_keyboard": teclado}
        return int(self._llamar("sendMessage", datos)["message_id"])

    def editar(self, message_id: int, texto: str) -> None:
        """Reemplaza el texto y quita los botones."""
        self._llamar(
            "editMessageText",
            {
                "chat_id": self.chat_id,
                "message_id": message_id,
                "text": texto,
                "parse_mode": "HTML",
                "link_preview_options": {"is_disabled": True},
            },
        )

    def responder_boton(self, callback_id: str, texto: str = "") -> None:
        self._llamar("answerCallbackQuery", {"callback_query_id": callback_id, "text": texto})

    def webhook_activo(self) -> bool:
        """Con webhook (dashboard en Vercel) los botones llegan allá al instante;
        Telegram no deja usar getUpdates a la vez."""
        return bool(self._llamar("getWebhookInfo", {}).get("url"))

    def updates(self, offset: int) -> list[dict[str, Any]]:
        resultado: list[dict[str, Any]] = self._llamar(
            "getUpdates",
            {"offset": offset, "timeout": 0, "allowed_updates": ["message", "callback_query"]},
        )
        return resultado
