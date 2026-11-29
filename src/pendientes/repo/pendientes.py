"""Lectura y escritura de foros, personajes, temas, mensajes y pendientes."""

from __future__ import annotations

from collections.abc import Iterable
from datetime import datetime
from typing import Any, cast

from pendientes.domain.avisos import PendienteAviso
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
from pendientes.domain.reglas import estado_tras_clasificar, vencimiento_tema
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


def marcar_revisado(db: Supabase, foro_id: int, cuando: datetime) -> None:
    db.update("foro", {"id": f"eq.{foro_id}"}, {"revisado_en": _iso(cuando)})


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
            avisos_antes_horas=tuple(f["avisos_antes_horas"] or ()),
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
            "select": "id,clave,titulo,seccion,tipo_id,clasificado,"
            "plazo_modo,plazo_horas,vence_el,iniciado_en,"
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
            titulo=f["titulo"],
            seccion=f["seccion"],
            iniciado_en=_fecha(f["iniciado_en"]),
        )
    return temas


def claves_archivadas(db: Supabase, foro_id: int) -> set[str]:
    filas = db.select(
        "tema", {"select": "clave", "foro_id": f"eq.{foro_id}", "estado": "eq.archivado"}
    )
    return {f["clave"] for f in filas}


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
                **({"iniciado_en": _iso(t.iniciado_en)} if t.iniciado_en else {}),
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
    for tema_id, datos in plan.datos_tema.items():
        db.update("tema", {"id": f"eq.{tema_id}"}, datos)
    for r in plan.reanclas:
        db.update(
            "pendiente",
            {"id": f"eq.{r.pendiente_id}"},
            {"creado_en": _iso(r.creado_en), "vence_en": _iso(r.vence_en) if r.vence_en else None},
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


# --- Telegram -------------------------------------------------------------------------


def pendientes_para_avisos(db: Supabase) -> list[PendienteAviso]:
    filas = db.select(
        "pendiente",
        {
            "select": "id,titulo,tipo_id,creado_en,vence_en,estado,tema_id,"
            "tema(url,nombre,titulo,clasificado,foro(nombre),personaje(nombre))",
            "estado": f"in.{ACTIVOS}",
            "order": "creado_en",
        },
    )
    avisos: list[PendienteAviso] = []
    for f in filas:
        tema = f.get("tema") or {}
        avisos.append(
            PendienteAviso(
                id=f["id"],
                titulo=tema.get("nombre") or tema.get("titulo") or f["titulo"],
                url=tema.get("url"),
                foro=(tema.get("foro") or {}).get("nombre", "—") if tema else "Anotado a mano",
                personaje=(tema.get("personaje") or {}).get("nombre"),
                tema_id=f["tema_id"],
                clasificado=bool(tema.get("clasificado", True)),
                tipo_id=f["tipo_id"],
                creado_en=cast(datetime, _fecha(f["creado_en"])),
                vence_en=_fecha(f["vence_en"]),
                estado=f["estado"],
            )
        )
    return avisos


def avisos_enviados(db: Supabase, pendiente_ids: Iterable[int]) -> dict[int, set[str]]:
    ids = sorted(set(pendiente_ids))
    if not ids:
        return {}
    filas = db.select(
        "aviso",
        {"select": "pendiente_id,clave", "pendiente_id": f"in.({','.join(map(str, ids))})"},
    )
    enviados: dict[int, set[str]] = {}
    for f in filas:
        enviados.setdefault(f["pendiente_id"], set()).add(f["clave"])
    return enviados


def marcar_avisos(db: Supabase, pendiente_id: int, claves: Iterable[str]) -> None:
    db.insert(
        "aviso",
        [{"pendiente_id": pendiente_id, "clave": c} for c in claves],
        ignorar_duplicados=True,
    )


def ultimo_update(db: Supabase) -> int:
    filas = db.select("bot_estado", {"select": "ultimo_update", "id": "eq.1"})
    return int(filas[0]["ultimo_update"]) if filas else 0


def guardar_ultimo_update(db: Supabase, update_id: int) -> None:
    db.update("bot_estado", {"id": "eq.1"}, {"ultimo_update": update_id})


def clasificar_tema(db: Supabase, tema_id: int, tipo: TipoActividad, ahora: datetime) -> str:
    """Clasifica con el plazo del tipo (desde el bot) y recalcula sus pendientes sin cerrar.

    Devuelve el nombre del tema.
    """
    filas = db.select("tema", {"select": "titulo,nombre,iniciado_en", "id": f"eq.{tema_id}"})
    if not filas:
        raise ValueError(f"El tema {tema_id} no existe")
    nombre = str(filas[0]["nombre"] or filas[0]["titulo"])
    db.update(
        "tema",
        {"id": f"eq.{tema_id}"},
        {
            "tipo_id": tipo.id,
            "plazo_modo": "tipo",
            "plazo_horas": None,
            "vence_el": None,
            "clasificado": True,
        },
    )
    pendientes = db.select(
        "pendiente",
        {"select": "id,creado_en,estado", "tema_id": f"eq.{tema_id}", "estado": f"in.{ACTIVOS}"},
    )
    for p in pendientes:
        vence = vencimiento_tema(
            True,
            PlazoTema(),
            tipo,
            cast(datetime, _fecha(p["creado_en"])),
            _fecha(filas[0]["iniciado_en"]),
        )
        db.update(
            "pendiente",
            {"id": f"eq.{p['id']}"},
            {
                "tipo_id": tipo.id,
                "vence_en": _iso(vence),
                "estado": estado_tras_clasificar(p["estado"], vence, ahora),
            },
        )
    return nombre


def checkin_de(db: Supabase, fecha: str) -> Fila | None:
    filas = db.select("checkin", {"select": "fecha,respuesta,nota", "fecha": f"eq.{fecha}"})
    return filas[0] if filas else None


def guardar_checkin(db: Supabase, fecha: str, respuesta: str) -> None:
    db.insert("checkin", [{"fecha": fecha, "respuesta": respuesta}], fusionar_en="fecha")


def guardar_nota(db: Supabase, fecha: str, nota: str) -> None:
    db.update("checkin", {"fecha": f"eq.{fecha}"}, {"nota": nota})
