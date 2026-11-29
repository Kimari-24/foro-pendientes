"""Reglas de pendientes. Funciones puras: reciben el estado y devuelven qué cambiar.

- Un tema empieza a seguirse cuando publica uno de mis personajes.
- En un tema seguido, un mensaje ajeno abre un pendiente (si no hay uno abierto).
- Un mensaje mío cierra el pendiente abierto: a tiempo o tarde según su vencimiento.
- El plazo cuenta desde la fecha del mensaje ajeno, no desde la detección.
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field, replace
from datetime import UTC, datetime, timedelta

from pendientes.domain.modelos import (
    Cierre,
    EstadoPendiente,
    Mensaje,
    NuevoMensaje,
    NuevoPendiente,
    NuevoTema,
    PendienteActivo,
    Personaje,
    Plan,
    PlazoTema,
    Reancla,
    TemaSeguido,
    TipoActividad,
)

ZONA_LOCAL = timedelta(
    hours=-6
)  # Ciudad de México: UTC-6 todo el año (sin horario de verano desde 2022)


def personaje_de(mensaje: Mensaje, personajes: Iterable[Personaje]) -> Personaje | None:
    """El personaje mío que escribió el mensaje, o None si es ajeno.

    En SMF se compara el número de perfil `u=`; si el personaje no lo tiene, el nombre.
    """
    autor = mensaje.autor.casefold().strip()
    for p in personajes:
        if p.perfil_id and mensaje.autor_perfil_id:
            if p.perfil_id == mensaje.autor_perfil_id:
                return p
        elif p.nombre.casefold().strip() == autor:
            return p
    return None


def tipo_por_seccion(seccion: str | None, tipos: Iterable[TipoActividad]) -> TipoActividad | None:
    if not seccion:
        return None
    buscada = seccion.casefold().strip()
    for t in tipos:
        if any(s.casefold().strip() == buscada for s in t.secciones):
            return t
    return None


def vencimiento(
    tipo: TipoActividad | None, desde: datetime, inicio: datetime | None = None
) -> datetime | None:
    """Fecha límite para responder, o None si el tipo no tiene plazo.

    `inicio` es cuándo empezó el tema: "fin de mes" es el del mes en que empezó
    (una MT de noviembre vence el 30 de noviembre aunque te respondan en diciembre).
    """
    if tipo is None:
        return None
    if tipo.plazo_horas is not None:
        return desde + timedelta(hours=tipo.plazo_horas)
    if tipo.plazo_fin_de_mes:
        return fin_de_mes(inicio or desde)
    return None


def fin_de_mes(desde: datetime) -> datetime:
    """Último instante del mes en CDMX (= 00:00 del día 1 siguiente, hora local)."""
    local = desde + ZONA_LOCAL
    siguiente = (local.replace(day=28) + timedelta(days=4)).replace(
        day=1, hour=0, minute=0, second=0, microsecond=0
    )
    return (siguiente - ZONA_LOCAL).astimezone(UTC)


def vencimiento_tema(
    clasificado: bool,
    plazo: PlazoTema,
    tipo: TipoActividad | None,
    desde: datetime,
    inicio: datetime | None = None,
) -> datetime | None:
    """Vencimiento de un pendiente según el plazo confirmado del tema."""
    if not clasificado:
        return None
    if plazo.modo == "horas" and plazo.horas:
        return desde + timedelta(hours=plazo.horas)
    if plazo.modo == "fecha":
        return plazo.vence_el
    if plazo.modo == "fin_de_mes":
        return fin_de_mes(inicio or desde)
    if plazo.modo == "sin_plazo":
        return None
    return vencimiento(tipo, desde, inicio)


def url_del_tema(url_mensaje: str) -> str:
    """Enlace al tema, no a un mensaje: sin `/msgNNN/#msgNNN` (SMF) ni `#NNNN` (Foroactivo)."""
    sin_ancla = url_mensaje.split("#", 1)[0]
    if "/msg" in sin_ancla:
        return sin_ancla.split("/msg", 1)[0].rstrip("/") + "/"
    return sin_ancla


def estado_al_cerrar(vence_en: datetime | None, cerrado_en: datetime) -> EstadoPendiente:
    return "cerrado_tarde" if vence_en is not None and cerrado_en > vence_en else "cerrado_a_tiempo"


@dataclass(slots=True)
class _EstadoTema:
    tipo: TipoActividad | None
    abierto: PendienteActivo | NuevoPendiente | None
    clasificado: bool = True
    plazo: PlazoTema = field(default_factory=PlazoTema)
    inicio: datetime | None = None


def planificar(
    mensajes: Iterable[Mensaje],
    personajes: Iterable[Personaje],
    tipos: Iterable[TipoActividad],
    temas: Mapping[str, TemaSeguido],
    vistos: set[str],
    archivados: set[str] | None = None,
) -> Plan:
    """Decide qué temas seguir y qué pendientes abrir o cerrar con los mensajes nuevos de un foro.

    `temas` son los temas activos del foro por clave; `vistos`, los guid ya guardados;
    `archivados`, claves de temas terminados que no se vuelven a seguir solos.
    """
    personajes = list(personajes)
    tipos_por_id = {t.id: t for t in tipos}
    plan = Plan()
    estados: dict[str, _EstadoTema] = {
        clave: _EstadoTema(
            tipos_por_id.get(t.tipo_id) if t.tipo_id else None,
            t.pendiente,
            t.clasificado,
            t.plazo,
            t.iniciado_en,
        )
        for clave, t in temas.items()
    }
    mensajes = sorted(mensajes, key=lambda m: (m.publicado_en, m.guid))
    nuevos = [m for m in mensajes if m.guid not in vistos]

    # Título y sección según el feed (el más reciente manda), también con mensajes ya vistos:
    # así un tema agregado a mano pierde el título sacado del enlace.
    for m in mensajes:
        seguido = temas.get(m.tema_clave)
        if seguido is None:
            continue
        cambios = plan.datos_tema.get(seguido.id, {})
        if m.tema_titulo and m.tema_titulo != seguido.titulo:
            cambios["titulo"] = m.tema_titulo
        if m.seccion and not seguido.seccion:
            cambios["seccion"] = m.seccion
        if cambios:
            plan.datos_tema[seguido.id] = cambios
    vistos = set(vistos)

    for m in nuevos:
        if m.guid in vistos:  # repetido dentro del mismo feed
            continue
        vistos.add(m.guid)
        mio = personaje_de(m, personajes)
        estado = estados.get(m.tema_clave)

        if estado is None:
            if mio is None or m.tema_clave in (archivados or set()):
                continue  # tema que no sigo, o que archivé
            tipo = tipo_por_seccion(m.seccion, tipos_por_id.values())
            plan.temas.append(
                NuevoTema(
                    clave=m.tema_clave,
                    titulo=m.tema_titulo,
                    url=url_del_tema(m.url),
                    seccion=m.seccion,
                    personaje_id=mio.id,
                    tipo_id=tipo.id if tipo else None,
                    iniciado_en=m.publicado_en,
                )
            )
            # La sección solo sugiere el tipo: el tema queda por clasificar en el dashboard.
            estado = estados[m.tema_clave] = _EstadoTema(
                tipo, None, clasificado=False, inicio=m.publicado_en
            )

        plan.mensajes.append(
            NuevoMensaje(
                guid=m.guid,
                tema_clave=m.tema_clave,
                autor=m.autor,
                es_mio=mio is not None,
                publicado_en=m.publicado_en,
            )
        )

        if _es_anterior_al_alta(estado, m):
            _corregir_alta(estado, m, mio is not None, plan)
        elif mio is not None:
            _cerrar(estado, m.publicado_en, plan)
        elif estado.abierto is None:
            nuevo = NuevoPendiente(
                tema_clave=m.tema_clave,
                tipo_id=estado.tipo.id if estado.tipo else None,
                titulo=m.tema_titulo,
                creado_en=m.publicado_en,
                vence_en=vencimiento_tema(
                    estado.clasificado, estado.plazo, estado.tipo, m.publicado_en, estado.inicio
                ),
            )
            plan.pendientes.append(nuevo)
            estado.abierto = nuevo

    return plan


def _es_anterior_al_alta(estado: _EstadoTema, m: Mensaje) -> bool:
    """El pendiente guardado es más nuevo que este mensaje: se abrió a mano al agregar el tema."""
    abierto = estado.abierto
    return isinstance(abierto, PendienteActivo) and m.publicado_en < abierto.creado_en


def _corregir_alta(estado: _EstadoTema, m: Mensaje, es_mio: bool, plan: Plan) -> None:
    """El feed dice quién escribió antes de que agregaras el tema; eso manda sobre la hora del alta.

    - Mensaje ajeno: el pendiente cuenta desde ese mensaje (así la métrica de respuesta es real).
    - Mensaje mío sin ajeno antes: ya habías respondido, el pendiente sobraba y se descarta.
    """
    abierto = estado.abierto
    assert isinstance(abierto, PendienteActivo)
    if es_mio:
        plan.cierres.append(Cierre(abierto.id, m.publicado_en, "descartado"))
        estado.abierto = None
        return
    vence = vencimiento_tema(
        estado.clasificado, estado.plazo, estado.tipo, m.publicado_en, estado.inicio
    )
    plan.reanclas.append(Reancla(abierto.id, m.publicado_en, vence))
    estado.abierto = replace(abierto, creado_en=m.publicado_en, vence_en=vence)


def _cerrar(estado: _EstadoTema, cuando: datetime, plan: Plan) -> None:
    abierto = estado.abierto
    if abierto is None:
        return
    final = estado_al_cerrar(abierto.vence_en, cuando)
    if isinstance(abierto, NuevoPendiente):
        abierto.cerrado_en = cuando
        abierto.estado = final
    else:
        plan.cierres.append(Cierre(abierto.id, cuando, final))
    estado.abierto = None


def estado_tras_clasificar(
    estado: EstadoPendiente, vence_en: datetime | None, ahora: datetime
) -> EstadoPendiente:
    """Estado de un pendiente sin cerrar cuando su tema recibe un plazo nuevo."""
    if vence_en is not None:
        return "atrasado" if vence_en < ahora else "abierto"
    return "abierto" if estado == "atrasado" else estado


def actualizar_estados(
    pendientes: Iterable[PendienteActivo],
    tipos: Mapping[int, TipoActividad],
    ahora: datetime,
) -> list[tuple[int, EstadoPendiente]]:
    """Cambios por paso del tiempo.

    Abierto -> atrasado al vencer; sin plazo -> dormido tras N días sin responder.
    """
    cambios: list[tuple[int, EstadoPendiente]] = []
    for p in pendientes:
        if p.estado != "abierto":
            continue
        tipo = tipos.get(p.tipo_id) if p.tipo_id is not None else None
        if p.vence_en is not None:
            if ahora > p.vence_en and (tipo is None or tipo.puede_atrasarse):
                cambios.append((p.id, "atrasado"))
        elif (
            tipo is not None
            and tipo.aviso_inactividad_dias is not None
            and ahora - p.creado_en > timedelta(days=tipo.aviso_inactividad_dias)
        ):
            cambios.append((p.id, "dormido"))
    return cambios
