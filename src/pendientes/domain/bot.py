"""Botones del bot y lectura de lo que respondo. Funciones puras (sin red).

Datos de los botones (máx. 64 bytes en Telegram):
- `c:<tema_id>:<tipo_id>`  clasificar un tema nuevo con el plazo de ese tipo
- `k:<YYYY-MM-DD>:<si|no|atrasado>`  respuesta al check-in del día
- `h:<pendiente_id>`  marcar como hecho un pendiente anotado a mano (/nuevo)
Un texto normal después del check-in se guarda como nota de ese check-in.
"""

from __future__ import annotations

import re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any, Literal

from pendientes.domain.modelos import TipoActividad

Respuesta = Literal["si", "no", "atrasado"]
Boton = dict[str, str]
Teclado = list[list[Boton]]

_CLASIFICAR = re.compile(r"^c:(\d+):(\d+)$")
_CHECKIN = re.compile(r"^k:(\d{4}-\d{2}-\d{2}):(si|no|atrasado)$")


@dataclass(frozen=True, slots=True)
class Clasificar:
    tema_id: int
    tipo_id: int


@dataclass(frozen=True, slots=True)
class ResponderCheckin:
    fecha: str
    respuesta: Respuesta


@dataclass(frozen=True, slots=True)
class Nota:
    texto: str


@dataclass(frozen=True, slots=True)
class Inicio:
    pass


Accion = Clasificar | ResponderCheckin | Nota | Inicio


@dataclass(frozen=True, slots=True)
class Update:
    update_id: int
    chat_id: int | None
    accion: Accion | None
    callback_id: str | None = None
    message_id: int | None = None  # mensaje con los botones, para editarlo


def interpretar(u: Mapping[str, Any]) -> Update:
    update_id = int(u["update_id"])
    if cb := u.get("callback_query"):
        mensaje = cb.get("message") or {}
        chat = (mensaje.get("chat") or {}).get("id")
        datos = str(cb.get("data") or "")
        accion: Accion | None = None
        if m := _CLASIFICAR.match(datos):
            accion = Clasificar(int(m.group(1)), int(m.group(2)))
        elif m := _CHECKIN.match(datos):
            accion = ResponderCheckin(m.group(1), m.group(2))  # type: ignore[arg-type]
        return Update(update_id, chat, accion, str(cb["id"]), mensaje.get("message_id"))

    if msg := u.get("message"):
        chat = (msg.get("chat") or {}).get("id")
        texto = str(msg.get("text") or "").strip()
        if texto.startswith("/start"):
            return Update(update_id, chat, Inicio())
        if texto and not texto.startswith("/"):
            return Update(update_id, chat, Nota(texto[:1000]))
        return Update(update_id, chat, None)

    return Update(update_id, None, None)


def botones_tipos(tema_id: int, tipos: Iterable[TipoActividad], por_fila: int = 3) -> Teclado:
    botones = [{"text": t.nombre, "callback_data": f"c:{tema_id}:{t.id}"} for t in tipos]
    return [botones[i : i + por_fila] for i in range(0, len(botones), por_fila)]


def botones_hecho(pendiente_id: int) -> Teclado:
    """Para pendientes anotados a mano con /nuevo (los atiende el webhook del dashboard)."""
    return [[{"text": "Ya lo hice", "callback_data": f"h:{pendiente_id}"}]]


def botones_checkin(fecha: str) -> Teclado:
    return [
        [
            {"text": "Sí", "callback_data": f"k:{fecha}:si"},
            {"text": "No", "callback_data": f"k:{fecha}:no"},
            {"text": "Atrasado", "callback_data": f"k:{fecha}:atrasado"},
        ]
    ]


# Bogotá (UTC-5, sin horario de verano): tu hora para el check-in y las notas.
# Los plazos de los temas siguen en hora de CDMX (reglas.ZONA_LOCAL).
ZONA_USUARIO = timedelta(hours=-5)


def dia_local(ahora: datetime) -> str:
    """Día calendario en tu hora (Bogotá)."""
    return (ahora + ZONA_USUARIO).date().isoformat()


def dia_de_la_nota(ahora: datetime) -> str:
    """Una nota escrita hasta las 6 a. m. va al check-in de la noche anterior."""
    return dia_local(ahora - timedelta(hours=6))
