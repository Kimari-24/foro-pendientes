"""Recolector: lee los foros, sigue temas y abre o cierra pendientes.

Uso (local):  uv run --env-file .env python -m pendientes.jobs.poll [--seco]
En GitHub Actions corre cada 30 minutos con los secretos como variables de entorno.
"""

from __future__ import annotations

import argparse
import sys
from collections.abc import Callable
from datetime import UTC, datetime
from functools import partial
from urllib.parse import urlsplit

from pendientes.domain.modelos import Foro, Mensaje
from pendientes.domain.reglas import actualizar_estados, planificar
from pendientes.feeds import foroactivo, smf
from pendientes.feeds.descarga import descargar
from pendientes.jobs.bot import enviar_avisos, procesar_updates
from pendientes.notify.telegram import Telegram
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
    archivados = repo.claves_archivadas(db, foro.id)
    plan = planificar(mensajes, personajes, repo.tipos(db), temas, vistos, archivados)
    if not seco:
        if not plan.vacio():
            repo.guardar(db, foro.id, plan, temas)
        repo.marcar_revisado(db, foro.id, datetime.now(UTC))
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
    parser.add_argument(
        "--sin-telegram",
        action="store_true",
        help="no lee botones ni envía avisos (la PC de casa; de eso se encarga GitHub)",
    )
    args = parser.parse_args(argv)

    db = Supabase.desde_entorno()
    tg = None if args.sin_telegram or args.seco else Telegram.desde_entorno()
    fallos = 0

    # Primero mis respuestas: una clasificación cambia los plazos de lo que sigue
    if tg:
        fallos += _paso("Telegram", partial(procesar_updates, db, tg, datetime.now(UTC)))
    for foro in filtrar(repo.foros(db), solo=args.solo, omitir=args.omitir):
        fallos += _paso(foro.nombre, partial(procesar_foro, db, foro, seco=args.seco))
    print(actualizar_vencidos(db, datetime.now(UTC), seco=args.seco))
    if tg:
        fallos += _paso("Telegram", partial(enviar_avisos, db, tg, datetime.now(UTC)))
    if args.seco:
        print("(modo seco: no se guardó nada)")
    return 1 if fallos else 0


def _paso(nombre: str, hacer: Callable[[], str]) -> int:
    """Ejecuta un paso; si falla lo informa y sigue con los demás. Devuelve 1 si falló."""
    try:
        print(hacer())
        return 0
    except Exception as e:
        print(f"{nombre}: ERROR {type(e).__name__}: {e}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
