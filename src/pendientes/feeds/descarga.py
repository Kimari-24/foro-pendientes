"""Descarga de feeds por HTTP (una sola consulta por foro y ejecución)."""

from __future__ import annotations

import httpx

_CABECERAS = {"User-Agent": "foro-pendientes/0.1 (lector personal de feeds)"}


def descargar(url: str, *, timeout: float = 20.0) -> bytes:
    respuesta = httpx.get(url, headers=_CABECERAS, timeout=timeout, follow_redirects=True)
    respuesta.raise_for_status()
    return respuesta.content
