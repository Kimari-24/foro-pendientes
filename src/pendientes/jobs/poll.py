"""Recolector: lee los foros, sigue temas y abre o cierra pendientes.

Uso (local):  uv run --env-file .env python -m pendientes.jobs.poll [--seco]
En GitHub Actions corre cada 30 minutos con los secretos como variables de entorno.
"""

from __future__ import annotations

import argparse
import sys
from collections.abc import Callable
from datetime import UTC, datetime
from urllib.parse import urlsplit

from pendientes.domain.modelos import Foro, Mensaje
from pendientes.domain.reglas import actualizar_estados, planificar
from pendientes.feeds import foroactivo, smf
from pendientes.feeds.descarga import descargar
from pendientes.repo import pendientes as repo
from pendientes.repo.supabase import Supabase

Descargar = Callable[[str], bytes]


def portada(url_feed: str) -> str:
    partes = urlsplit(url_feed)
    return f"{partes.scheme}://{partes.netloc}/"


def leer_foro(foro: Foro, bajar: Descargar = descargar) -> list[Mensaje]:
    if foro.tipo == "smf":
        return smf.leer(bajar(foro.url_feed))
    html = bajar(portada(foro.url_feed)).decode("utf-8", errors="replace")
    return foroactivo.leer(bajar(foro.url_feed), html)


def procesar_foro(db: Supabase, foro: Foro, *, seco: bool, bajar: Descargar = descargar) -> str:
    mensajes = leer_foro(foro, bajar)
    personajes = repo.personajes(db, foro.id)
    if not personajes:
        return f"{foro.nombre}: {len(mensajes)} mensajes leídos; sin personajes registrados"
    temas = repo.temas_activos(db, foro.id)
    vistos = repo.guids_vistos(db, foro.id, (m.guid for m in mensajes))
    plan = planificar(mensajes, personajes, repo.tipos(db), temas, vistos)
    if not seco and not plan.vacio():
        repo.guardar(db, foro.id, plan, temas)
    cerrados = sum(1 for p in plan.pendientes if p.estado != "abierto") + len(plan.cierres)
    abiertos = sum(1 for p in plan.pendientes if p.estado == "abierto")
    return (
        f"{foro.nombre}: {len(mensajes)} leídos, {len(plan.mensajes)} nuevos en temas seguidos, "
        f"{len(plan.temas)} temas nuevos, {abiertos} pendientes abiertos, {cerrados} cerrados"
    )


def actualizar_vencidos(db: Supabase, ahora: datetime, *, seco: bool) -> str:
    tipos = {t.id: t for t in repo.tipos(db)}
    cambios = actualizar_estados(repo.pendientes_abiertos(db), tipos, ahora)
    if not seco:
        for pendiente_id, estado in cambios:
            repo.cambiar_estado(db, pendiente_id, estado)
    atrasados = sum(1 for _, e in cambios if e == "atrasado")
    return f"Estados: {atrasados} pasan a atrasado, {len(cambios) - atrasados} a dormido"


def filtrar(foros: list[Foro], *, solo: str = "", omitir: str = "") -> list[Foro]:
    """Filtra por comienzo del nombre. Harrypotterhead bloquea a GitHub (Cloudflare),
    así que en Actions se omite y lo lee la PC de casa."""

    def lista(texto: str) -> list[str]:
        return [t.strip().casefold() for t in texto.split(",") if t.strip()]

    def coincide(foro: Foro, prefijos: list[str]) -> bool:
        return any(foro.nombre.casefold().startswith(p) for p in prefijos)

    incluir, excluir = lista(solo), lista(omitir)
    return [f for f in foros if (not incluir or coincide(f, incluir)) and not coincide(f, excluir)]


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seco", action="store_true", help="calcula todo pero no guarda nada")
    parser.add_argument(
        "--solo", default="", help="solo estos foros (comienzo del nombre, separados por comas)"
    )
    parser.add_argument("--omitir", default="", help="omite estos foros (igual que --solo)")
    args = parser.parse_args(argv)

    db = Supabase.desde_entorno()
    fallos = 0
    for foro in filtrar(repo.foros(db), solo=args.solo, omitir=args.omitir):
        try:
            print(procesar_foro(db, foro, seco=args.seco))
        except Exception as e:  # un foro caído no detiene al otro
            fallos += 1
            print(f"{foro.nombre}: ERROR {type(e).__name__}: {e}", file=sys.stderr)
    print(actualizar_vencidos(db, datetime.now(UTC), seco=args.seco))
    if args.seco:
        print("(modo seco: no se guardó nada)")
    return 1 if fallos else 0


if __name__ == "__main__":
    sys.exit(main())
