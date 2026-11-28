"""Lectura y escritura de foros, personajes, temas, mensajes y pendientes."""

from __future__ import annotations

from collections.abc import Iterable
from datetime import datetime
from typing import Any, cast

from pendientes.domain.modelos import (
    EstadoPendiente,
    Foro,
    PendienteActivo,
    Personaje,
    Plan,
    PlazoTema,
    TemaSeguido,
    TipoActividad,
)
from pendientes.repo.supabase import Fila, Supabase

ACTIVOS = "(abierto,atrasado,dormido)"


def _fecha(valor: Any) -> datetime | None:
    return datetime.fromisoformat(str(valor)) if valor else None


def _iso(valor: datetime | None) -> str | None:
    return valor.isoformat() if valor else None


def foros(db: Supabase) -> list[Foro]:
    return [
        Foro(f["id"], f["nombre"], f["tipo"], f["url_feed"])
        for f in db.select("foro", {"select": "id,nombre,tipo,url_feed", "order": "id"})
    ]


def personajes(db: Supabase, foro_id: int) -> list[Personaje]:
    filas = db.select(
        "personaje", {"select": "id,nombre,perfil_id", "foro_id": f"eq.{foro_id}", "order": "id"}
    )
    return [Personaje(f["id"], f["nombre"], f["perfil_id"]) for f in filas]


def tipos(db: Supabase) -> list[TipoActividad]:
    filas = db.select("tipo_actividad", {"select": "*", "order": "id"})
    return [
        TipoActividad(
            id=f["id"],
            nombre=f["nombre"],
            plazo_horas=f["plazo_horas"],
            plazo_fin_de_mes=f["plazo_fin_de_mes"],
            aviso_inactividad_dias=f["aviso_inactividad_dias"],
            puede_atrasarse=f["puede_atrasarse"],
            secciones=tuple(f["secciones"] or ()),
        )
        for f in filas
    ]


def _pendiente(f: Fila) -> PendienteActivo:
    return PendienteActivo(
        id=f["id"],
        creado_en=cast(datetime, _fecha(f["creado_en"])),
        vence_en=_fecha(f["vence_en"]),
        estado=f["estado"],
        tipo_id=f["tipo_id"],
    )


def temas_activos(db: Supabase, foro_id: int) -> dict[str, TemaSeguido]:
    """Temas que sigo en el foro, con su pendiente sin cerrar si lo hay."""
    filas = db.select(
        "tema",
        {
            "select": "id,clave,tipo_id,clasificado,plazo_modo,plazo_horas,vence_el,"
            "pendiente(id,creado_en,vence_en,estado,tipo_id)",
            "foro_id": f"eq.{foro_id}",
            "estado": "eq.activo",
            "pendiente.estado": f"in.{ACTIVOS}",
        },
    )
    temas: dict[str, TemaSeguido] = {}
    for f in filas:
        abiertos = f.get("pendiente") or []
        temas[f["clave"]] = TemaSeguido(
            id=f["id"],
            clave=f["clave"],
            tipo_id=f["tipo_id"],
            pendiente=_pendiente(abiertos[0]) if abiertos else None,
            clasificado=f["clasificado"],
            plazo=PlazoTema(f["plazo_modo"], f["plazo_horas"], _fecha(f["vence_el"])),
        )
    return temas


def guids_vistos(db: Supabase, foro_id: int, guids: Iterable[str]) -> set[str]:
    lista = sorted(set(guids))
    if not lista:
        return set()
    filas = db.select(
        "mensaje",
        {"select": "guid", "foro_id": f"eq.{foro_id}", "guid": f"in.({','.join(lista)})"},
    )
    return {f["guid"] for f in filas}


def guardar(db: Supabase, foro_id: int, plan: Plan, temas: dict[str, TemaSeguido]) -> None:
    """Guarda el plan. Orden: temas nuevos (para tener su id), mensajes, pendientes, cierres."""
    ids = {clave: t.id for clave, t in temas.items()}
    creados = db.insert(
        "tema",
        [
            {
                "foro_id": foro_id,
                "clave": t.clave,
                "titulo": t.titulo,
                "url": t.url,
                "seccion": t.seccion,
                "personaje_id": t.personaje_id,
                "tipo_id": t.tipo_id,
            }
            for t in plan.temas
        ],
        devolver="id,clave",
    )
    ids.update({f["clave"]: f["id"] for f in creados})

    db.insert(
        "mensaje",
        [
            {
                "foro_id": foro_id,
                "guid": m.guid,
                "tema_id": ids[m.tema_clave],
                "autor": m.autor,
                "es_mio": m.es_mio,
                "publicado_en": _iso(m.publicado_en),
            }
            for m in plan.mensajes
        ],
        ignorar_duplicados=True,
    )
    db.insert(
        "pendiente",
        [
            {
                "tema_id": ids[p.tema_clave],
                "tipo_id": p.tipo_id,
                "titulo": p.titulo,
                "creado_en": _iso(p.creado_en),
                "vence_en": _iso(p.vence_en),
                "cerrado_en": _iso(p.cerrado_en),
                "estado": p.estado,
            }
            for p in plan.pendientes
        ],
    )
    for c in plan.cierres:
        db.update(
            "pendiente",
            {"id": f"eq.{c.pendiente_id}"},
            {"cerrado_en": _iso(c.cerrado_en), "estado": c.estado},
        )


def pendientes_abiertos(db: Supabase) -> list[PendienteActivo]:
    filas = db.select(
        "pendiente", {"select": "id,creado_en,vence_en,estado,tipo_id", "estado": "eq.abierto"}
    )
    return [_pendiente(f) for f in filas]


def cambiar_estado(db: Supabase, pendiente_id: int, estado: EstadoPendiente) -> None:
    db.update("pendiente", {"id": f"eq.{pendiente_id}"}, {"estado": estado})
