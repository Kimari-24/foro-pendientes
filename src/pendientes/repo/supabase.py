"""Cliente mínimo de la API REST de Supabase (PostgREST) con la secret key.

Las llaves nuevas (`sb_secret_…`) no son JWT: van solo en la cabecera `apikey`.
"""

from __future__ import annotations

import os
from collections.abc import Mapping, Sequence
from typing import Any

import httpx

Fila = dict[str, Any]


class Supabase:
    def __init__(self, url: str, llave: str, *, cliente: httpx.Client | None = None) -> None:
        self._c = cliente or httpx.Client(
            base_url=f"{url.rstrip('/')}/rest/v1",
            headers={"apikey": llave, "Content-Type": "application/json"},
            timeout=20.0,
        )

    @classmethod
    def desde_entorno(cls) -> Supabase:
        url = os.environ.get("SUPABASE_URL")
        llave = os.environ.get("SUPABASE_SECRET_KEY")
        if not url or not llave:
            raise RuntimeError("Faltan SUPABASE_URL o SUPABASE_SECRET_KEY en el entorno")
        return cls(url, llave)

    def select(self, tabla: str, params: Mapping[str, str] | None = None) -> list[Fila]:
        r = self._c.get(f"/{tabla}", params=dict(params or {}))
        _revisar(r)
        filas: list[Fila] = r.json()
        return filas

    def insert(
        self,
        tabla: str,
        filas: Sequence[Mapping[str, Any]],
        *,
        devolver: str | None = None,
        ignorar_duplicados: bool = False,
        fusionar_en: str | None = None,
    ) -> list[Fila]:
        """`fusionar_en`: columna única; si ya existe la fila, se actualiza (upsert)."""
        if not filas:
            return []
        prefer = ["return=representation" if devolver else "return=minimal"]
        if ignorar_duplicados:
            prefer.append("resolution=ignore-duplicates")
        if fusionar_en:
            prefer.append("resolution=merge-duplicates")
        params = {"select": devolver} if devolver else {}
        if fusionar_en:
            params["on_conflict"] = fusionar_en
        r = self._c.post(
            f"/{tabla}", json=list(filas), params=params, headers={"Prefer": ",".join(prefer)}
        )
        _revisar(r)
        return list(r.json()) if devolver else []

    def update(self, tabla: str, filtro: Mapping[str, str], valores: Mapping[str, Any]) -> None:
        r = self._c.patch(
            f"/{tabla}",
            params=dict(filtro),
            json=dict(valores),
            headers={"Prefer": "return=minimal"},
        )
        _revisar(r)


class ErrorSupabase(RuntimeError):
    pass


def _revisar(r: httpx.Response) -> None:
    if r.is_error:
        raise ErrorSupabase(f"{r.request.method} {r.request.url.path}: {r.status_code} {r.text}")
