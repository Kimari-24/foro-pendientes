"""Lado Telegram del recolector: lee mis respuestas a los botones y envía avisos."""

from __future__ import annotations

import contextlib
import html
import sys
from datetime import datetime

from pendientes.domain.avisos import avisos_por_enviar, fecha_legible
from pendientes.domain.bot import (
    Clasificar,
    Inicio,
    Nota,
    ResponderCheckin,
    Update,
    botones_hecho,
    botones_tipos,
    dia_de_la_nota,
    interpretar,
)
from pendientes.notify.telegram import ErrorTelegram, Telegram
from pendientes.repo import pendientes as repo
from pendientes.repo.supabase import Supabase

MAX_AVISOS = 15  # por ejecución, para no inundar el chat tras días apagado
RESPUESTAS = {"si": "Sí", "no": "No", "atrasado": "Atrasado"}


def procesar_updates(db: Supabase, tg: Telegram, ahora: datetime) -> str:
    if tg.webhook_activo():
        return "Telegram: los botones los atiende el webhook del dashboard"
    ultimo = repo.ultimo_update(db)
    hechos = 0
    for crudo in tg.updates(ultimo + 1):
        u = interpretar(crudo)
        ultimo = max(ultimo, u.update_id)
        if u.chat_id != tg.chat_id or u.accion is None:
            continue  # solo obedece a mi chat
        try:
            _atender(db, tg, u, ahora)
            hechos += 1
        except Exception as e:  # una respuesta rara no bloquea las demás
            print(f"Telegram: no se pudo atender {u.accion}: {e}", file=sys.stderr)
    repo.guardar_ultimo_update(db, ultimo)
    return f"Telegram: {hechos} respuestas atendidas"


def _atender(db: Supabase, tg: Telegram, u: Update, ahora: datetime) -> None:
    accion = u.accion
    if isinstance(accion, Clasificar):
        ya = db.select("tema", {"select": "clasificado", "id": f"eq.{accion.tema_id}"})
        if ya and ya[0]["clasificado"]:  # botón de un aviso viejo: no pisar lo confirmado
            if u.callback_id:
                _confirmar(tg, u.callback_id, "Ya estaba clasificado")
            return
        tipos = {t.id: t for t in repo.tipos(db)}
        tipo = tipos[accion.tipo_id]
        nombre = repo.clasificar_tema(db, accion.tema_id, tipo, ahora)
        if u.callback_id:
            _confirmar(tg, u.callback_id, f"Guardado: {tipo.nombre}")
        if u.message_id:
            tg.editar(
                u.message_id,
                f"<b>{html.escape(nombre)}</b> clasificado como {html.escape(tipo.nombre)}.\n"
                "Si el plazo o el nombre son otros, cámbialos en Por clasificar.",
            )
    elif isinstance(accion, ResponderCheckin):
        repo.guardar_checkin(db, accion.fecha, accion.respuesta)
        texto = RESPUESTAS[accion.respuesta]
        if u.callback_id:
            _confirmar(tg, u.callback_id, f"Guardado: {texto}")
        if u.message_id:
            tg.editar(
                u.message_id,
                f"Check-in del {accion.fecha}: <b>{texto}</b>.\n"
                "Si quieres dejar una nota de hoy, escríbela aquí.",
            )
    elif isinstance(accion, Nota):
        fecha = dia_de_la_nota(ahora)
        if repo.checkin_de(db, fecha):
            repo.guardar_nota(db, fecha, accion.texto)
            tg.enviar(f"Nota guardada en el check-in del {fecha}.")
        else:
            tg.enviar("Primero responde el check-in de hoy y después me mandas la nota.")
    elif isinstance(accion, Inicio):
        tg.enviar(
            "Hola. Por aquí te van a llegar los avisos de tus foros y el check-in de las 9 p. m."
        )


def _confirmar(tg: Telegram, callback_id: str, texto: str) -> None:
    """Quita el reloj del botón. Telegram solo lo acepta unos segundos después del toque,
    y el bot lee los botones cada 30 min: si ya caducó, no pasa nada (el mensaje se edita igual)."""
    with contextlib.suppress(ErrorTelegram):
        tg.responder_boton(callback_id, texto)


def enviar_avisos(db: Supabase, tg: Telegram, ahora: datetime) -> str:
    pendientes = repo.pendientes_para_avisos(db)
    tipos_lista = repo.tipos(db)
    tipos = {t.id: t for t in tipos_lista}
    enviados = repo.avisos_enviados(db, (p.id for p in pendientes))
    avisos = avisos_por_enviar(pendientes, tipos, enviados, ahora)
    for a in avisos[:MAX_AVISOS]:
        teclado = (
            botones_tipos(a.pendiente.tema_id, tipos_lista)
            if a.clasificar and a.pendiente.tema_id
            else botones_hecho(a.pendiente.id)
            if a.pendiente.tema_id is None  # anotado a mano: nadie lo cierra en el foro
            else None
        )
        tg.enviar(a.texto, teclado)
        repo.marcar_avisos(db, a.pendiente.id, a.marcar)
    resto = len(avisos) - MAX_AVISOS
    return f"Telegram: {min(len(avisos), MAX_AVISOS)} avisos enviados" + (
        f" ({resto} quedan para la próxima)" if resto > 0 else ""
    )


def resumen_checkin(db: Supabase, ahora: datetime) -> str:
    pendientes = repo.pendientes_para_avisos(db)
    atrasados = sum(1 for p in pendientes if p.estado == "atrasado")
    proximos = sorted(
        (p for p in pendientes if p.vence_en and p.vence_en > ahora and p.estado == "abierto"),
        key=lambda p: p.vence_en or ahora,
    )
    lineas = [f"Tienes <b>{len(pendientes)}</b> por responder, {atrasados} atrasados."]
    if proximos:
        p = proximos[0]
        assert p.vence_en is not None
        lineas.append(
            f"Lo siguiente que vence: {html.escape(p.titulo)}, el {fecha_legible(p.vence_en)}."
        )
    return "\n".join(lineas)
