"""Qué avisos de Telegram enviar y con qué texto. Funciones puras.

- `nuevo`: al detectar el pendiente (con botones de tipo si el tema está sin clasificar).
- `antes_<h>`: h horas antes de vencer, según el tipo (0 = al vencer).
- `inactivo_<d>`: para tipos sin plazo, tras d días sin responder.

Si el programa estuvo apagado y se juntan varios recordatorios, se envía solo el más
urgente y los demás se marcan como enviados.
"""

from __future__ import annotations

import html
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from datetime import datetime, timedelta

from pendientes.domain.modelos import EstadoPendiente, TipoActividad
from pendientes.domain.reglas import ZONA_LOCAL

AVISOS_POR_DEFECTO = (24, 6, 0)
SIN_CERRAR: frozenset[EstadoPendiente] = frozenset({"abierto", "atrasado", "dormido"})

_DIAS = ("lun", "mar", "mié", "jue", "vie", "sáb", "dom")
_MESES = ("ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic")


@dataclass(frozen=True, slots=True)
class PendienteAviso:
    id: int
    titulo: str
    url: str | None
    foro: str
    personaje: str | None
    tema_id: int | None
    clasificado: bool
    tipo_id: int | None
    creado_en: datetime
    vence_en: datetime | None
    estado: EstadoPendiente


@dataclass(frozen=True, slots=True)
class Aviso:
    pendiente: PendienteAviso
    clave: str
    marcar: tuple[str, ...]  # claves que quedan como enviadas (incluye las que se saltan)
    texto: str  # HTML de Telegram
    clasificar: bool = False  # añadir botones de tipo


def fecha_legible(fecha: datetime) -> str:
    """'sáb 29 nov, 3:05 p. m. (CDMX)'. Un plazo que cierra a las 00:00 se muestra como 11:59 p. m.
    del día anterior: "fin de mes" se lee como el último día del mes y no como el 1 del siguiente.
    """
    local = fecha + ZONA_LOCAL
    if local.hour == 0 and local.minute == 0:
        local -= timedelta(minutes=1)
    hora = local.hour % 12 or 12
    sufijo = "a. m." if local.hour < 12 else "p. m."
    return (
        f"{_DIAS[local.weekday()]} {local.day} {_MESES[local.month - 1]}, "
        f"{hora}:{local.minute:02d} {sufijo} (CDMX)"
    )


def _cabecera(p: PendienteAviso) -> str:
    titulo = html.escape(p.titulo)
    enlace = f'<a href="{html.escape(p.url)}">{titulo}</a>' if p.url else f"<b>{titulo}</b>"
    quien = f" · {html.escape(p.personaje)}" if p.personaje else ""
    return f"{enlace}\n<i>{html.escape(p.foro)}{quien}</i>"


def _texto_nuevo(p: PendienteAviso) -> str:
    if not p.clasificado:
        plazo = "Tema nuevo. ¿De qué tipo es? El plazo se cuenta desde su mensaje."
    elif p.vence_en:
        plazo = f"Vence el {fecha_legible(p.vence_en)}"
    else:
        plazo = "Sin plazo"
    return f"Te toca responder\n{_cabecera(p)}\n{plazo}"


def _texto_antes(p: PendienteAviso, horas: int) -> str:
    assert p.vence_en is not None
    if horas == 0:
        return f"Venció el plazo\n{_cabecera(p)}\nVencía el {fecha_legible(p.vence_en)}"
    falta = f"{horas // 24} días" if horas >= 48 and horas % 24 == 0 else f"{horas} h"
    return f"Quedan {falta} para responder\n{_cabecera(p)}\nVence el {fecha_legible(p.vence_en)}"


def _texto_inactivo(p: PendienteAviso, dias: int) -> str:
    return f"Llevas {dias} días sin responder\n{_cabecera(p)}"


def _antes_vencidos(
    p: PendienteAviso, tipo: TipoActividad | None, ya: set[str], ahora: datetime
) -> list[int]:
    if p.vence_en is None:
        return []
    horas = (tipo.avisos_antes_horas if tipo else ()) or AVISOS_POR_DEFECTO
    return sorted(
        h for h in horas if ahora >= p.vence_en - timedelta(hours=h) and f"antes_{h}" not in ya
    )


def avisos_por_enviar(
    pendientes: Iterable[PendienteAviso],
    tipos: Mapping[int, TipoActividad],
    enviados: Mapping[int, set[str]],
    ahora: datetime,
) -> list[Aviso]:
    """Un mensaje como máximo por pendiente y ejecución."""
    avisos: list[Aviso] = []
    for p in pendientes:
        if p.estado not in SIN_CERRAR:
            continue
        ya = enviados.get(p.id, set())
        tipo = tipos.get(p.tipo_id) if p.tipo_id is not None else None
        vencidos = _antes_vencidos(p, tipo, ya, ahora)

        if "nuevo" not in ya:
            marcar = ("nuevo", *(f"antes_{h}" for h in vencidos))
            avisos.append(Aviso(p, "nuevo", marcar, _texto_nuevo(p), clasificar=not p.clasificado))
        elif vencidos:
            h = vencidos[0]  # el más urgente
            marcar = tuple(f"antes_{x}" for x in vencidos)
            avisos.append(Aviso(p, f"antes_{h}", marcar, _texto_antes(p, h)))
        elif p.vence_en is None and tipo and tipo.aviso_inactividad_dias:
            d = tipo.aviso_inactividad_dias
            clave = f"inactivo_{d}"
            if clave not in ya and ahora - p.creado_en >= timedelta(days=d):
                avisos.append(Aviso(p, clave, (clave,), _texto_inactivo(p, d)))
    return avisos
