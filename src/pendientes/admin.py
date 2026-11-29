"""Configuración desde la terminal: personajes y secciones.

    uv run --env-file .env python -m pendientes.admin personajes
    uv run --env-file .env python -m pendientes.admin agregar "Elara Vance" --foro harry
    uv run --env-file .env python -m pendientes.admin secciones
    uv run --env-file .env python -m pendientes.admin asignar "Club de duelos" Duelo
    uv run --env-file .env python -m pendientes.admin seguir <enlace del tema> --personaje Kristina

`--foro` acepta el comienzo del nombre (sin importar mayúsculas). En SMF, si no das
`--perfil`, se busca el número u= del personaje en el feed actual.
"""

from __future__ import annotations

import argparse
import re
import sys
from collections import Counter
from datetime import UTC, datetime
from urllib.parse import urlsplit

from pendientes.domain.modelos import Foro
from pendientes.feeds import foroactivo, smf
from pendientes.feeds.comun import FeedInvalidoError, titulo_desde_url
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


def foro_de_enlace(foros: list[Foro], url: str) -> Foro:
    host = urlsplit(url).netloc.casefold()
    for f in foros:
        if urlsplit(f.url_feed).netloc.casefold() == host:
            return f
    raise SystemExit(f"El enlace no es de ningún foro registrado: {host}")


def clave_de_enlace(foro: Foro, url: str) -> str:
    """La misma clave que da el feed para ese tema."""
    if foro.tipo == "foroactivo":
        return foroactivo.clave_tema(url)
    try:
        return smf.clave_tema(url)
    except FeedInvalidoError:  # enlace al tema, no a un mensaje
        partes = urlsplit(url)
        ruta = re.sub(r"/(\d+|new)$", "", partes.path.rstrip("/"), flags=re.IGNORECASE)
        return f"{partes.scheme}://{partes.netloc}{ruta}"


def cmd_seguir(db: Supabase, url: str, personaje_txt: str, con_pendiente: bool) -> None:
    """Sigue un tema donde ya te toca responder (anterior a registrar al personaje)."""
    foro = foro_de_enlace(repo.foros(db), url)
    personajes = [
        p
        for p in repo.personajes(db, foro.id)
        if p.nombre.casefold().startswith(personaje_txt.casefold())
    ]
    if len(personajes) != 1:
        raise SystemExit(f"Personaje '{personaje_txt}' no encontrado o ambiguo en {foro.nombre}")
    personaje = personajes[0]
    clave = clave_de_enlace(foro, url)

    existente = db.select(
        "tema", {"select": "id,estado", "foro_id": f"eq.{foro.id}", "clave": f"eq.{clave}"}
    )
    if existente:
        tema_id = existente[0]["id"]
        if existente[0]["estado"] != "activo":
            db.update("tema", {"id": f"eq.{tema_id}"}, {"estado": "activo"})
        print("Ese tema ya estaba registrado.")
    else:
        titulo = titulo_desde_url(url)
        creado = db.insert(
            "tema",
            [
                {
                    "foro_id": foro.id,
                    "clave": clave,
                    "titulo": titulo,
                    "url": url,
                    "personaje_id": personaje.id,
                }
            ],
            devolver="id",
        )
        tema_id = creado[0]["id"]
        print(f'Siguiendo "{titulo}" con {personaje.nombre}.')

    if con_pendiente:
        abiertos = db.select(
            "pendiente",
            {"select": "id", "tema_id": f"eq.{tema_id}", "estado": f"in.{repo.ACTIVOS}"},
        )
        if abiertos:
            print("Ya tenía un pendiente abierto.")
        else:
            titulo_tema = db.select("tema", {"select": "titulo", "id": f"eq.{tema_id}"})[0][
                "titulo"
            ]
            db.insert(
                "pendiente",
                [
                    {
                        "tema_id": tema_id,
                        "titulo": titulo_tema,
                        "creado_en": datetime.now(UTC).isoformat(),
                    }
                ],
            )
            print("Pendiente abierto desde ahora. Ponle tipo, nombre y plazo en Por clasificar.")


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
    g = sub.add_parser("seguir", help="sigue a mano un tema donde ya te toca responder")
    g.add_argument("enlace")
    g.add_argument("--personaje", required=True)
    g.add_argument(
        "--sin-pendiente", action="store_true", help="solo seguirlo, sin abrir un pendiente"
    )
    args = p.parse_args(argv)

    db = Supabase.desde_entorno()
    if args.cmd == "personajes":
        cmd_personajes(db)
    elif args.cmd == "agregar":
        cmd_agregar(db, args.nombre, args.foro, args.perfil)
    elif args.cmd == "secciones":
        cmd_secciones(db)
    elif args.cmd == "asignar":
        cmd_asignar(db, args.seccion, args.tipo)
    else:
        cmd_seguir(db, args.enlace, args.personaje, not args.sin_pendiente)
    return 0


if __name__ == "__main__":
    sys.exit(main())
