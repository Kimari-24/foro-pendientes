"""Utilidades compartidas por los lectores de feeds."""

from __future__ import annotations

import calendar
import html
import time
from datetime import UTC, datetime
from typing import Any

import feedparser


class FeedInvalidoError(ValueError):
    """El feed no se pudo interpretar o le falta un dato obligatorio."""


def parsear(contenido: bytes | str) -> Any:
    """Parsea el XML y falla si no trae ninguna entrada válida."""
    resultado = feedparser.parse(contenido)
    if resultado.bozo and not resultado.entries:
        raise FeedInvalidoError(f"Feed ilegible: {resultado.get('bozo_exception')}")
    return resultado


def fecha_utc(entrada: Any) -> datetime:
    """Fecha de publicación de la entrada como datetime UTC."""
    struct: time.struct_time | None = entrada.get("published_parsed") or entrada.get(
        "updated_parsed"
    )
    if struct is None:
        raise FeedInvalidoError(f"Entrada sin fecha: {entrada.get('id')}")
    return datetime.fromtimestamp(calendar.timegm(struct), tz=UTC)


def texto(entrada: Any, campo: str) -> str:
    valor = entrada.get(campo)
    if not valor:
        raise FeedInvalidoError(f"Entrada sin '{campo}': {entrada.get('id')}")
    # SMF mete entidades dentro de CDATA ("&amp;"): llegan como texto literal
    return html.unescape(str(valor)).strip()


def primera_categoria(entrada: Any) -> str | None:
    etiquetas = entrada.get("tags") or []
    for etiqueta in etiquetas:
        termino = etiqueta.get("term") or etiqueta.get("label")
        if termino:
            return str(termino).strip()
    return None


def titulo_desde_url(url: str) -> str:
    """Título aproximado sacado del enlace (sin tildes), para temas seguidos a mano.

    `.../gran-bretana/el-baile-de-invierno-62303/` -> "El baile de invierno"
    `.../t3019p10-no-quiero-recordarte#30309` -> "No quiero recordarte"
    """
    import re
    from urllib.parse import urlsplit

    ruta = urlsplit(url).path.rstrip("/")
    ultimo = ruta.rsplit("/", 1)[-1]
    if ultimo.startswith("msg"):  # enlace a un mensaje de SMF
        ultimo = ruta.rsplit("/", 2)[-2]
    ultimo = re.sub(r"^t\d+(?:p\d+)?-", "", ultimo)  # Foroactivo
    ultimo = re.sub(r"-\d+$", "", ultimo)  # número de tema al final (SMF)
    texto = ultimo.replace("-", " ").strip()
    return texto[:1].upper() + texto[1:] if texto else url
