"""Lector de Foroactivo (Eternal Spirit Gods).

El RSS (`/rss`) trae un ítem por tema con el id y la hora del ÚLTIMO mensaje
(en `<comments>` y `<pubDate>`), pero su `dc:creator` es quien CREÓ el tema.
El autor del último mensaje sale del widget "temas recientes" de la portada,
que lista los últimos temas con `#<id de mensaje>` y su autor.

Por eso cada ejecución hace dos consultas: `/rss` y la portada `/`.
Un ítem del RSS cuyo último mensaje no aparece en el widget se omite: es más
antiguo que los temas recientes y ya se procesó en una ejecución anterior.
"""

from __future__ import annotations

import html
import re

from pendientes.domain.modelos import Mensaje
from pendientes.feeds.comun import (
    FeedInvalidoError,
    fecha_utc,
    parsear,
    primera_categoria,
    texto,
)

_TEMA = re.compile(r"/t(\d+)(?:p\d+)?-")
_ID_MENSAJE = re.compile(r"#(\d+)$")
_FILA = re.compile(r'<div class="mod-recent-row">(.*?)</div>', re.S)
_ENLACE = re.compile(r'href="[^"#]*#(\d+)"')
_AUTOR = re.compile(r'class="mod-recent-author">(.*?)</span>\s*</span>', re.S)
_ICONO = re.compile(r"<i\b[^>]*>.*?</i>", re.S)
_ETIQUETA = re.compile(r"<[^>]+>")


def clave_tema(url: str) -> str:
    """Número `tNNNN` del enlace, p. ej. `/t1234p10-titulo#5678` -> `1234`."""
    if m := _TEMA.search(url):
        return m.group(1)
    raise FeedInvalidoError(f"No se encontró el tema en el enlace: {url}")


def autores_recientes(portada_html: str) -> dict[str, str]:
    """Id de mensaje -> autor, leído del widget de temas recientes."""
    autores: dict[str, str] = {}
    for fila in _FILA.findall(portada_html):
        enlace = _ENLACE.search(fila)
        autor = _AUTOR.search(fila)
        if not enlace or not autor:
            continue
        sin_icono = _ICONO.sub("", autor.group(1))
        nombre = html.unescape(_ETIQUETA.sub("", sin_icono)).strip()
        if nombre:
            autores[enlace.group(1)] = nombre
    return autores


def leer(rss: bytes | str, portada_html: str) -> list[Mensaje]:
    feed = parsear(rss)
    autores = autores_recientes(portada_html)
    if not autores:
        raise FeedInvalidoError("La portada no trae el widget de temas recientes")

    mensajes: list[Mensaje] = []
    for entrada in feed.entries:
        url_mensaje = str(entrada.get("comments") or "")
        m = _ID_MENSAJE.search(url_mensaje)
        if not m:
            raise FeedInvalidoError(f"Ítem sin id de último mensaje: {entrada.get('link')}")
        id_mensaje = m.group(1)
        autor = autores.get(id_mensaje)
        if autor is None:
            continue
        mensajes.append(
            Mensaje(
                guid=id_mensaje,
                tema_clave=clave_tema(texto(entrada, "link")),
                tema_titulo=texto(entrada, "title"),
                url=url_mensaje,
                autor=autor,
                publicado_en=fecha_utc(entrada),
                seccion=primera_categoria(entrada),
            )
        )
    return mensajes
