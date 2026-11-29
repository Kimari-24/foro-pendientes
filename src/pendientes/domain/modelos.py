"""Modelos de dominio, sin dependencias de red ni de base de datos."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from typing import Literal

EstadoPendiente = Literal[
    "abierto", "cerrado_a_tiempo", "atrasado", "cerrado_tarde", "dormido", "descartado"
]


@dataclass(frozen=True, slots=True)
class Foro:
    id: int
    nombre: str
    tipo: Literal["smf", "foroactivo"]
    url_feed: str


@dataclass(frozen=True, slots=True)
class Mensaje:
    """Un mensaje leído de un feed, en formato común para ambos foros."""

    guid: str
    tema_clave: str
    tema_titulo: str
    url: str
    autor: str
    publicado_en: datetime  # siempre con zona horaria (UTC)
    autor_perfil_id: str | None = None  # número u= en SMF
    seccion: str | None = None


@dataclass(frozen=True, slots=True)
class Personaje:
    id: int
    nombre: str
    perfil_id: str | None = None


@dataclass(frozen=True, slots=True)
class TipoActividad:
    id: int
    nombre: str
    plazo_horas: int | None = None
    plazo_fin_de_mes: bool = False
    aviso_inactividad_dias: int | None = None
    puede_atrasarse: bool = True
    secciones: tuple[str, ...] = ()
    avisos_antes_horas: tuple[int, ...] = ()


@dataclass(frozen=True, slots=True)
class PendienteActivo:
    """Pendiente sin cerrar (abierto, atrasado o dormido) ya guardado en la base."""

    id: int
    creado_en: datetime
    vence_en: datetime | None
    estado: EstadoPendiente
    tipo_id: int | None = None


PlazoModo = Literal["tipo", "horas", "fecha", "fin_de_mes", "sin_plazo"]


@dataclass(frozen=True, slots=True)
class PlazoTema:
    """Plazo confirmado para un tema; `tipo` usa el plazo de su tipo de actividad."""

    modo: PlazoModo = "tipo"
    horas: int | None = None
    vence_el: datetime | None = None


@dataclass(frozen=True, slots=True)
class TemaSeguido:
    id: int
    clave: str
    tipo_id: int | None
    pendiente: PendienteActivo | None = None
    # Mientras no lo clasifico en el dashboard, sus pendientes no tienen vencimiento.
    clasificado: bool = True
    plazo: PlazoTema = field(default_factory=PlazoTema)
    titulo: str = ""
    seccion: str | None = None
    iniciado_en: datetime | None = None


@dataclass(slots=True)
class NuevoTema:
    clave: str
    titulo: str
    url: str
    seccion: str | None
    personaje_id: int
    tipo_id: int | None
    iniciado_en: datetime | None = None


@dataclass(slots=True)
class NuevoMensaje:
    guid: str
    tema_clave: str
    autor: str
    es_mio: bool
    publicado_en: datetime


@dataclass(slots=True)
class NuevoPendiente:
    tema_clave: str
    tipo_id: int | None
    titulo: str
    creado_en: datetime
    vence_en: datetime | None
    # Si respondo en la misma ejecución, se guarda ya cerrado.
    cerrado_en: datetime | None = None
    estado: EstadoPendiente = "abierto"


@dataclass(frozen=True, slots=True)
class Cierre:
    pendiente_id: int
    cerrado_en: datetime
    estado: EstadoPendiente


@dataclass(frozen=True, slots=True)
class Reancla:
    """Pendiente abierto a mano que pasa a contar desde el mensaje ajeno real del feed."""

    pendiente_id: int
    creado_en: datetime
    vence_en: datetime | None


@dataclass(slots=True)
class Plan:
    """Cambios que deja una lectura del feed, listos para guardar."""

    temas: list[NuevoTema] = field(default_factory=list)
    mensajes: list[NuevoMensaje] = field(default_factory=list)
    pendientes: list[NuevoPendiente] = field(default_factory=list)
    cierres: list[Cierre] = field(default_factory=list)
    reanclas: list[Reancla] = field(default_factory=list)
    # tema_id -> {"titulo": ..., "seccion": ...} con lo que dice el feed (temas agregados a mano)
    datos_tema: dict[int, dict[str, str]] = field(default_factory=dict)

    def vacio(self) -> bool:
        return not (
            self.temas
            or self.mensajes
            or self.pendientes
            or self.cierres
            or self.reanclas
            or self.datos_tema
        )
