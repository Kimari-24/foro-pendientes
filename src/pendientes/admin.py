"""Configuración desde la terminal: personajes y secciones.

    uv run --env-file .env python -m pendientes.admin personajes
    uv run --env-file .env python -m pendientes.admin agregar "Elara Vance" --foro harry
    uv run --env-file .env python -m pendientes.admin secciones
    uv run --env-file .env python -m pendientes.admin asignar "Club de duelos" Duelo

`--foro` acepta el comienzo del nombre (sin importar mayúsculas). En SMF, si no das
`--perfil`, se busca el número u= del personaje en el feed actual.
"""

from __future__ import annotations

import argparse
import sys
from collections import Counter

from pendientes.domain.modelos import Foro
from pendientes.jobs.poll import leer_foro
from pendientes.repo import pendientes as repo
from pendientes.repo.supabase import Supabase


def elegir_foro(foros: list[Foro], texto: str) -> Foro:
    t = texto.casefold()
    opciones = [f for f in foros if f.nombre.casefold().startswith(t)]
    if len(opciones) != 1:
        nombres = ", ".join(f.nombre for f in foros)
        raise SystemExit(f"Foro '{texto}' no encontrado o ambiguo. Foros: {nombres}")
    return opciones[0]


def cmd_personajes(db: Supabase) -> None:
    for foro in repo.foros(db):
        print(f"{foro.nombre}:")
        lista = repo.personajes(db, foro.id)
        for p in lista:
            print(f"  - {p.nombre}" + (f" (u={p.perfil_id})" if p.perfil_id else ""))
        if not lista:
            print("  (ninguno)")


def cmd_agregar(db: Supabase, nombre: str, foro_txt: str, perfil: str | None) -> None:
    foro = elegir_foro(repo.foros(db), foro_txt)
    if foro.tipo == "smf" and perfil is None:
        vistos = {
            m.autor_perfil_id for m in leer_foro(foro) if m.autor.casefold() == nombre.casefold()
        }
        vistos.discard(None)
        if len(vistos) == 1:
            perfil = vistos.pop()
            print(f"Perfil encontrado en el feed: u={perfil}")
        else:
            print("No aparece en el feed actual: se identificará por nombre (puedes dar --perfil).")
    db.insert("personaje", [{"foro_id": foro.id, "nombre": nombre, "perfil_id": perfil}])
    print(f"Agregado {nombre} en {foro.nombre}.")


def cmd_secciones(db: Supabase) -> None:
    asignadas = {s.casefold(): t.nombre for t in repo.tipos(db) for s in t.secciones}
    for foro in repo.foros(db):
        cuenta = Counter(m.seccion for m in leer_foro(foro) if m.seccion)
        print(f"{foro.nombre} (secciones con actividad reciente):")
        for seccion, n in cuenta.most_common():
            tipo = asignadas.get(seccion.casefold(), "— sin tipo")
            print(f"  {seccion:<35} {n:>3} mensajes   {tipo}")


def cmd_asignar(db: Supabase, seccion: str, tipo_txt: str) -> None:
    tipos = repo.tipos(db)
    tipo = next((t for t in tipos if t.nombre.casefold() == tipo_txt.casefold()), None)
    if tipo is None:
        raise SystemExit(
            f"Tipo '{tipo_txt}' no existe. Tipos: {', '.join(t.nombre for t in tipos)}"
        )
    for t in tipos:  # una sección pertenece a un solo tipo
        if any(s.casefold() == seccion.casefold() for s in t.secciones) and t.id != tipo.id:
            resto = [s for s in t.secciones if s.casefold() != seccion.casefold()]
            db.update("tipo_actividad", {"id": f"eq.{t.id}"}, {"secciones": resto})
    if not any(s.casefold() == seccion.casefold() for s in tipo.secciones):
        db.update(
            "tipo_actividad", {"id": f"eq.{tipo.id}"}, {"secciones": [*tipo.secciones, seccion]}
        )
    print(f"'{seccion}' -> {tipo.nombre}. Aplica a los temas que se empiecen a seguir desde ahora.")


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("personajes", help="lista mis personajes por foro")
    a = sub.add_parser("agregar", help="registra un personaje")
    a.add_argument("nombre")
    a.add_argument("--foro", required=True)
    a.add_argument("--perfil", help="número u= del perfil en SMF")
    sub.add_parser("secciones", help="secciones con actividad y su tipo asignado")
    s = sub.add_parser("asignar", help="asigna una sección a un tipo de pendiente")
    s.add_argument("seccion")
    s.add_argument("tipo")
    args = p.parse_args(argv)

    db = Supabase.desde_entorno()
    if args.cmd == "personajes":
        cmd_personajes(db)
    elif args.cmd == "agregar":
        cmd_agregar(db, args.nombre, args.foro, args.perfil)
    elif args.cmd == "secciones":
        cmd_secciones(db)
    else:
        cmd_asignar(db, args.seccion, args.tipo)
    return 0


if __name__ == "__main__":
    sys.exit(main())
