"""Lector del feed Atom de SMF 2.1.4 (harrypotterhead).

Solo el formato Atom trae al autor: index.php?action=.xml;type=atom;limit=50

El foro usa URLs amigables:
    https://harrypotterhead.com/foro/<seccion>/<tema>/msg336557/#msg336557
La clave del tema es el enlace antes de `/msg`. Si un moderador mueve el tema
de sección, la clave cambia y el tema se sigue como uno nuevo.
"""

from __future__ import annotations

import re

from pendientes.domain.modelos import Mensaje
from pendientes.feeds.comun import (
    FeedInvalidoError,
    fecha_utc,
    parsear,
    primera_categoria,
    texto,
)

_TEMA_CLASICO = re.compile(r"[?&;]topic=(\d+)")
_MSG = re.compile(r"(?:/msg|\.msg|msg=)(\d+)")
_PERFIL = re.compile(r"[?&;]u=(\d+)")
_PREFIJO_RE = re.compile(r"^(re:\s*)+", re.IGNORECASE)


def clave_tema(url: str) -> str:
    """Clave del tema: el enlace antes de `/msg` (o el número `topic=` en URLs clásicas)."""
    if m := _TEMA_CLASICO.search(url):
        return m.group(1)
    if "/msg" in url:
        return url.split("/msg", 1)[0].rstrip("/")
    raise FeedInvalidoError(f"No se encontró el tema en el enlace: {url}")


def numero_mensaje(*candidatos: str) -> str:
    """Número del mensaje.

    El `<id>` de SMF lleva una fecha que puede cambiar, así que no se usa entero como guid.
    """
    for candidato in candidatos:
        if m := _MSG.search(candidato):
            return m.group(1)
    raise FeedInvalidoError(f"No se encontró el número de mensaje en: {candidatos}")


def perfil_id(url_perfil: str | None) -> str | None:
    if not url_perfil:
        return None
    m = _PERFIL.search(url_perfil)
    return m.group(1) if m else None


def leer(contenido: bytes | str) -> list[Mensaje]:
    feed = parsear(contenido)
    mensajes: list[Mensaje] = []
    for entrada in feed.entries:
        url = texto(entrada, "link")
        detalle = entrada.get("author_detail") or {}
        mensajes.append(
            Mensaje(
                guid=numero_mensaje(url, str(entrada.get("id", ""))),
                tema_clave=clave_tema(url),
                tema_titulo=_PREFIJO_RE.sub("", texto(entrada, "title")),
                url=url,
                autor=texto(entrada, "author"),
                publicado_en=fecha_utc(entrada),
                autor_perfil_id=perfil_id(detalle.get("href")),
                seccion=primera_categoria(entrada),
            )
        )
    return mensajes
