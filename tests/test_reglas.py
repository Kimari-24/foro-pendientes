from datetime import UTC, datetime, timedelta
from typing import ClassVar

from pendientes.domain.modelos import (
    Mensaje,
    NuevoPendiente,
    PendienteActivo,
    Personaje,
    PlazoTema,
    TemaSeguido,
    TipoActividad,
)
from pendientes.domain.reglas import (
    actualizar_estados,
    personaje_de,
    planificar,
    tipo_por_seccion,
    vencimiento,
    vencimiento_tema,
)

T0 = datetime(2026, 11, 20, 15, 0, tzinfo=UTC)
YO = Personaje(id=1, nombre="Elara Vance", perfil_id="369")
YO_FA = Personaje(id=2, nombre="Kael")
DUELO = TipoActividad(id=10, nombre="Duelo", plazo_horas=48, secciones=("Club de duelos",))
MENSUAL = TipoActividad(id=11, nombre="Dinámica mensual", plazo_fin_de_mes=True)
SOCIAL = TipoActividad(
    id=12, nombre="Social", aviso_inactividad_dias=5, puede_atrasarse=False, secciones=("Tramas",)
)
TIPOS = [DUELO, MENSUAL, SOCIAL]


def msg(
    guid: str,
    horas: float,
    autor: str = "Otro",
    perfil: str | None = "1",
    tema: str = "t1",
    seccion: str | None = "Club de duelos",
) -> Mensaje:
    return Mensaje(
        guid=guid,
        tema_clave=tema,
        tema_titulo=f"Tema {tema}",
        url=f"https://foro/{tema}/msg{guid}",
        autor=autor,
        publicado_en=T0 + timedelta(hours=horas),
        autor_perfil_id=perfil,
        seccion=seccion,
    )


def mio(guid: str, horas: float, **kw: str) -> Mensaje:
    return msg(guid, horas, autor="Elara Vance", perfil="369", **kw)


class TestIdentificacion:
    def test_smf_por_perfil_aunque_cambie_el_nombre(self) -> None:
        assert personaje_de(msg("1", 0, autor="Elara V.", perfil="369"), [YO]) == YO

    def test_smf_mismo_nombre_otro_perfil_no_es_mio(self) -> None:
        assert personaje_de(msg("1", 0, autor="Elara Vance", perfil="5"), [YO]) is None

    def test_foroactivo_por_nombre_sin_importar_mayusculas(self) -> None:
        assert personaje_de(msg("1", 0, autor="kael ", perfil=None), [YO_FA]) == YO_FA


class TestPlazos:
    def test_tipo_por_seccion(self) -> None:
        assert tipo_por_seccion("club de duelos", TIPOS) == DUELO
        assert tipo_por_seccion("Gran Bretaña", TIPOS) is None
        assert tipo_por_seccion(None, TIPOS) is None

    def test_plazo_en_horas(self) -> None:
        assert vencimiento(DUELO, T0) == T0 + timedelta(hours=48)

    def test_fin_de_mes_en_hora_de_cdmx(self) -> None:
        # 30 nov 21:00 en CDMX = 1 dic 03:00 UTC: sigue siendo noviembre
        desde = datetime(2026, 12, 1, 3, 0, tzinfo=UTC)
        assert vencimiento(MENSUAL, desde) == datetime(2026, 12, 1, 6, 0, tzinfo=UTC)
        # diciembre pasa de año
        assert vencimiento(MENSUAL, datetime(2026, 12, 15, tzinfo=UTC)) == datetime(
            2027, 1, 1, 6, 0, tzinfo=UTC
        )

    def test_sin_tipo_o_sin_plazo(self) -> None:
        assert vencimiento(None, T0) is None
        assert vencimiento(SOCIAL, T0) is None


class TestPlanificar:
    def test_ignora_temas_ajenos(self) -> None:
        plan = planificar([msg("1", 0)], [YO], TIPOS, {}, set())
        assert plan.vacio()

    def test_sigue_el_tema_y_abre_pendiente_cuando_responden(self) -> None:
        plan = planificar([msg("2", 3), mio("1", 0)], [YO], TIPOS, {}, set())
        assert [(t.clave, t.personaje_id, t.tipo_id) for t in plan.temas] == [("t1", 1, 10)]
        assert plan.temas[0].iniciado_en == T0
        assert plan.temas[0].url == "https://foro/t1/"
        assert [(m.guid, m.es_mio) for m in plan.mensajes] == [("1", True), ("2", False)]
        assert len(plan.pendientes) == 1
        p = plan.pendientes[0]
        assert p.creado_en == T0 + timedelta(hours=3)
        assert p.vence_en is None  # tema nuevo: sin vencimiento hasta clasificarlo
        assert p.estado == "abierto"

    def test_tema_clasificado_usa_su_plazo(self) -> None:
        temas = {"t1": TemaSeguido(id=1, clave="t1", tipo_id=10)}
        plan = planificar([msg("2", 3)], [YO], TIPOS, temas, set())
        assert plan.pendientes[0].vence_en == T0 + timedelta(hours=51)

    def test_solo_un_pendiente_por_tema(self) -> None:
        plan = planificar([mio("1", 0), msg("2", 1), msg("3", 2)], [YO], TIPOS, {}, set())
        assert len(plan.pendientes) == 1
        assert plan.pendientes[0].creado_en == T0 + timedelta(hours=1)

    def test_respondo_en_la_misma_ejecucion(self) -> None:
        plan = planificar([mio("1", 0), msg("2", 1), mio("3", 5)], [YO], TIPOS, {}, set())
        p = plan.pendientes[0]
        assert (p.estado, p.cerrado_en) == ("cerrado_a_tiempo", T0 + timedelta(hours=5))

    def test_cierra_pendiente_guardado_a_tiempo_o_tarde(self) -> None:
        abierto = PendienteActivo(
            id=7, creado_en=T0, vence_en=T0 + timedelta(hours=48), estado="abierto", tipo_id=10
        )
        temas = {"t1": TemaSeguido(id=1, clave="t1", tipo_id=10, pendiente=abierto)}

        a_tiempo = planificar([mio("9", 20)], [YO], TIPOS, temas, set())
        assert [(c.pendiente_id, c.estado) for c in a_tiempo.cierres] == [(7, "cerrado_a_tiempo")]

        tarde = planificar([mio("9", 60)], [YO], TIPOS, temas, set())
        assert [(c.pendiente_id, c.estado) for c in tarde.cierres] == [(7, "cerrado_tarde")]

    def test_no_reprocesa_mensajes_vistos(self) -> None:
        temas = {
            "t1": TemaSeguido(
                id=1, clave="t1", tipo_id=10, titulo="Tema t1", seccion="Club de duelos"
            )
        }
        plan = planificar([msg("2", 1)], [YO], TIPOS, temas, {"2"})
        assert plan.vacio()

    def test_tema_seguido_usa_su_tipo_guardado(self) -> None:
        temas = {"t1": TemaSeguido(id=1, clave="t1", tipo_id=12)}
        plan = planificar([msg("2", 1, seccion="Club de duelos")], [YO], TIPOS, temas, set())
        assert isinstance(plan.pendientes[0], NuevoPendiente)
        assert (plan.pendientes[0].tipo_id, plan.pendientes[0].vence_en) == (12, None)

    def test_tema_archivado_no_se_vuelve_a_seguir(self) -> None:
        plan = planificar([mio("1", 0), msg("2", 1)], [YO], TIPOS, {}, set(), {"t1"})
        assert plan.vacio()

    # Tema agregado a mano: pendiente abierto a la hora del alta (T0) y el feed trae lo de antes.
    ALTA: ClassVar = {
        "t1": TemaSeguido(
            id=1,
            clave="t1",
            tipo_id=None,
            pendiente=PendienteActivo(id=7, creado_en=T0, vence_en=None, estado="abierto"),
        )
    }

    def test_alta_a_mano_cuenta_desde_el_mensaje_ajeno_real(self) -> None:
        mensajes = [msg("1", -30), msg("2", -20), mio("3", 1)]
        plan = planificar(mensajes, [YO], TIPOS, self.ALTA, set())
        assert [(r.pendiente_id, r.creado_en) for r in plan.reanclas] == [
            (7, T0 - timedelta(hours=30))
        ]
        assert [(c.pendiente_id, c.cerrado_en, c.estado) for c in plan.cierres] == [
            (7, T0 + timedelta(hours=1), "cerrado_a_tiempo")
        ]

    def test_alta_a_mano_con_mi_respuesta_antes_del_alta_se_cierra(self) -> None:
        plan = planificar([msg("1", -5), mio("2", -1)], [YO], TIPOS, self.ALTA, set())
        assert [(c.pendiente_id, c.cerrado_en) for c in plan.cierres] == [
            (7, T0 - timedelta(hours=1))
        ]
        assert plan.pendientes == []

    def test_alta_a_mano_cuando_ya_habia_respondido_se_descarta(self) -> None:
        plan = planificar([mio("1", -5)], [YO], TIPOS, self.ALTA, set())
        assert [(c.pendiente_id, c.estado) for c in plan.cierres] == [(7, "descartado")]
        assert plan.reanclas == [] and plan.pendientes == []

    def test_alta_a_mano_con_respuesta_y_luego_otro_mensaje(self) -> None:
        plan = planificar([mio("1", -5), msg("2", -3)], [YO], TIPOS, self.ALTA, set())
        assert [(c.pendiente_id, c.estado) for c in plan.cierres] == [(7, "descartado")]
        assert [p.creado_en for p in plan.pendientes] == [T0 - timedelta(hours=3)]

    def test_toma_titulo_y_seccion_del_feed(self) -> None:
        temas = {"t1": TemaSeguido(id=1, clave="t1", tipo_id=None, titulo="tema t1 sin tildes")}
        plan = planificar([msg("2", 1, seccion="Tramas")], [YO], TIPOS, temas, set())
        assert plan.datos_tema == {1: {"titulo": "Tema t1", "seccion": "Tramas"}}

    def test_seccion_sin_configurar_queda_sin_tipo(self) -> None:
        plan = planificar([mio("1", 0, seccion="Gran Bretaña")], [YO], TIPOS, {}, set())
        assert plan.temas[0].tipo_id is None


class TestEstados:
    TIPOS_ID: ClassVar[dict[int, TipoActividad]] = {t.id: t for t in TIPOS}

    def test_atrasado_al_vencer(self) -> None:
        p = PendienteActivo(1, T0, T0 + timedelta(hours=48), "abierto", 10)
        assert actualizar_estados([p], self.TIPOS_ID, T0 + timedelta(hours=47)) == []
        assert actualizar_estados([p], self.TIPOS_ID, T0 + timedelta(hours=49)) == [(1, "atrasado")]

    def test_dormido_tras_dias_sin_respuesta(self) -> None:
        p = PendienteActivo(2, T0, None, "abierto", 12)
        assert actualizar_estados([p], self.TIPOS_ID, T0 + timedelta(days=4)) == []
        assert actualizar_estados([p], self.TIPOS_ID, T0 + timedelta(days=6)) == [(2, "dormido")]

    def test_no_toca_atrasados_ni_dormidos(self) -> None:
        p = PendienteActivo(3, T0, T0, "atrasado", 10)
        assert actualizar_estados([p], self.TIPOS_ID, T0 + timedelta(days=9)) == []


class TestPlazoTema:
    def test_fin_de_mes_es_el_del_mes_en_que_empezo_el_tema(self) -> None:
        inicio = datetime(2026, 11, 3, 18, tzinfo=UTC)
        respuesta_en_diciembre = datetime(2026, 12, 2, 18, tzinfo=UTC)
        fin_nov = datetime(2026, 12, 1, 6, tzinfo=UTC)
        assert (
            vencimiento_tema(True, PlazoTema(), MENSUAL, respuesta_en_diciembre, inicio) == fin_nov
        )
        assert (
            vencimiento_tema(True, PlazoTema("fin_de_mes"), DUELO, respuesta_en_diciembre, inicio)
            == fin_nov
        )

    def test_url_del_tema(self) -> None:
        from pendientes.domain.reglas import url_del_tema

        assert url_del_tema("https://f.example/foro/sec/tema-x/msg9/#msg9") == (
            "https://f.example/foro/sec/tema-x/"
        )
        assert url_del_tema("https://f.example/t30p10-x#305") == "https://f.example/t30p10-x"

    def test_sin_clasificar_no_vence(self) -> None:
        assert vencimiento_tema(False, PlazoTema(), DUELO, T0) is None

    def test_modos(self) -> None:
        fecha = datetime(2026, 12, 15, 5, tzinfo=UTC)
        assert vencimiento_tema(True, PlazoTema(), DUELO, T0) == T0 + timedelta(hours=48)
        assert vencimiento_tema(True, PlazoTema("horas", 10), DUELO, T0) == T0 + timedelta(hours=10)
        assert vencimiento_tema(True, PlazoTema("fecha", vence_el=fecha), DUELO, T0) == fecha
        assert vencimiento_tema(True, PlazoTema("fin_de_mes"), DUELO, T0) == datetime(
            2026, 12, 1, 6, tzinfo=UTC
        )
        assert vencimiento_tema(True, PlazoTema("sin_plazo"), DUELO, T0) is None
