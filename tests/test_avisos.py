from datetime import UTC, datetime, timedelta

from pendientes.domain.avisos import PendienteAviso, avisos_por_enviar, fecha_legible
from pendientes.domain.bot import (
    Clasificar,
    Inicio,
    Nota,
    ResponderCheckin,
    botones_tipos,
    dia_de_la_nota,
    interpretar,
)
from pendientes.domain.modelos import EstadoPendiente, TipoActividad
from pendientes.domain.reglas import estado_tras_clasificar

T0 = datetime(2026, 11, 20, 15, 0, tzinfo=UTC)
DUELO = TipoActividad(id=1, nombre="Duelo", plazo_horas=48, avisos_antes_horas=(24, 6, 0))
SOCIAL = TipoActividad(id=9, nombre="Social", aviso_inactividad_dias=5, puede_atrasarse=False)
TIPOS = {1: DUELO, 9: SOCIAL}


def pend(
    tipo_id: int | None = 1,
    vence_horas: float | None = 48,
    clasificado: bool = True,
    estado: EstadoPendiente = "abierto",
) -> PendienteAviso:
    return PendienteAviso(
        id=7,
        titulo="Duelo <en> el patio",
        url="https://foro/t1",
        foro="Harrypotterhead",
        personaje="Kristina",
        tema_id=3,
        clasificado=clasificado,
        tipo_id=tipo_id,
        creado_en=T0,
        vence_en=None if vence_horas is None else T0 + timedelta(hours=vence_horas),
        estado=estado,
    )


def claves(
    p: PendienteAviso, enviados: set[str], horas: float
) -> list[tuple[str, tuple[str, ...]]]:
    avisos = avisos_por_enviar([p], TIPOS, {7: enviados}, T0 + timedelta(hours=horas))
    return [(a.clave, a.marcar) for a in avisos]


class TestAvisos:
    def test_primero_el_aviso_de_nuevo(self) -> None:
        assert claves(pend(), set(), 1) == [("nuevo", ("nuevo",))]

    def test_recordatorios_en_su_momento(self) -> None:
        assert claves(pend(), {"nuevo"}, 23) == []
        assert claves(pend(), {"nuevo"}, 24) == [("antes_24", ("antes_24",))]
        assert claves(pend(), {"nuevo", "antes_24"}, 42) == [("antes_6", ("antes_6",))]
        assert claves(pend(), {"nuevo", "antes_24", "antes_6"}, 48) == [("antes_0", ("antes_0",))]
        assert claves(pend(), {"nuevo", "antes_24", "antes_6", "antes_0"}, 60) == []

    def test_si_estuvo_apagado_solo_el_mas_urgente(self) -> None:
        assert claves(pend(), {"nuevo"}, 43) == [("antes_6", ("antes_6", "antes_24"))]

    def test_nuevo_tardio_marca_los_recordatorios_pasados(self) -> None:
        assert claves(pend(), set(), 30) == [("nuevo", ("nuevo", "antes_24"))]

    def test_sin_clasificar_lleva_botones_y_no_recuerda_plazos(self) -> None:
        p = pend(tipo_id=None, vence_horas=None, clasificado=False)
        [a] = avisos_por_enviar([p], TIPOS, {}, T0)
        assert a.clasificar and "¿De qué tipo es?" in a.texto
        assert claves(p, {"nuevo"}, 24 * 30) == []

    def test_inactividad_para_tipos_sin_plazo(self) -> None:
        p = pend(tipo_id=9, vence_horas=None)
        assert claves(p, {"nuevo"}, 24 * 4) == []
        assert claves(p, {"nuevo"}, 24 * 5) == [("inactivo_5", ("inactivo_5",))]
        assert claves(p, {"nuevo", "inactivo_5"}, 24 * 9) == []

    def test_cerrados_no_avisan(self) -> None:
        assert claves(pend(estado="cerrado_a_tiempo"), set(), 1) == []

    def test_texto_escapa_html_y_usa_hora_de_cdmx(self) -> None:
        [a] = avisos_por_enviar([pend()], TIPOS, {}, T0)
        assert "Duelo &lt;en&gt; el patio" in a.texto
        assert "Vence el dom 22 nov, 9:00 a. m." in a.texto

    def test_fecha_legible(self) -> None:
        noche = datetime(2026, 11, 29, 3, 5, tzinfo=UTC)
        assert fecha_legible(noche) == "sáb 28 nov, 9:05 p. m. (CDMX)"
        # fin de mes (00:00 del día 1 en CDMX) se lee como el último minuto del mes
        fin_nov = datetime(2026, 12, 1, 6, 0, tzinfo=UTC)
        assert fecha_legible(fin_nov) == "lun 30 nov, 11:59 p. m. (CDMX)"


class TestBot:
    def test_botones(self) -> None:
        cb = {
            "update_id": 5,
            "callback_query": {
                "id": "abc",
                "data": "c:3:1",
                "message": {"message_id": 44, "chat": {"id": 99}},
            },
        }
        u = interpretar(cb)
        assert (u.update_id, u.chat_id, u.accion, u.callback_id, u.message_id) == (
            5,
            99,
            Clasificar(3, 1),
            "abc",
            44,
        )
        cb["callback_query"]["data"] = "k:2026-11-28:atrasado"  # type: ignore[index]
        assert interpretar(cb).accion == ResponderCheckin("2026-11-28", "atrasado")
        cb["callback_query"]["data"] = "x:raro"  # type: ignore[index]
        assert interpretar(cb).accion is None

    def test_mensajes(self) -> None:
        def m(texto: str) -> dict[str, object]:
            return {"update_id": 1, "message": {"chat": {"id": 99}, "text": texto}}

        assert interpretar(m("/start")).accion == Inicio()
        assert interpretar(m("  respondí dos temas ")).accion == Nota("respondí dos temas")
        assert interpretar(m("/otro")).accion is None

    def test_botones_de_tipos_en_filas_de_tres(self) -> None:
        filas = botones_tipos(3, [DUELO, SOCIAL, DUELO, SOCIAL])
        assert [len(f) for f in filas] == [3, 1]
        assert filas[0][0] == {"text": "Duelo", "callback_data": "c:3:1"}

    def test_nota_de_madrugada_va_a_la_noche_anterior(self) -> None:
        assert dia_de_la_nota(datetime(2026, 11, 29, 7, 0, tzinfo=UTC)) == "2026-11-28"  # 2 a. m.
        assert dia_de_la_nota(datetime(2026, 11, 29, 11, 30, tzinfo=UTC)) == "2026-11-29"  # 6:30
        assert dia_de_la_nota(datetime(2026, 11, 29, 14, 0, tzinfo=UTC)) == "2026-11-29"


def test_estado_tras_clasificar() -> None:
    assert estado_tras_clasificar("abierto", T0, T0 + timedelta(hours=1)) == "atrasado"
    assert estado_tras_clasificar("atrasado", T0, T0 - timedelta(hours=1)) == "abierto"
    assert estado_tras_clasificar("atrasado", None, T0) == "abierto"
    assert estado_tras_clasificar("dormido", None, T0) == "dormido"
