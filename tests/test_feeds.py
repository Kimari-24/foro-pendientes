"""Tests de los lectores con XML/HTML reales descargados el 28-nov-2026."""

from datetime import UTC, datetime
from pathlib import Path

import pytest

from pendientes.domain.modelos import Mensaje
from pendientes.feeds import foroactivo, smf
from pendientes.feeds.comun import FeedInvalidoError

FIXTURES = Path(__file__).parent / "fixtures"


def _bytes(nombre: str) -> bytes:
    return (FIXTURES / nombre).read_bytes()


def _texto(nombre: str) -> str:
    return (FIXTURES / nombre).read_text(encoding="utf-8")


class TestSMF:
    @pytest.fixture(scope="class")
    @classmethod
    def mensajes(cls) -> list[Mensaje]:
        return smf.leer(_bytes("smf_atom.xml"))

    def test_lee_los_50_mensajes(self, mensajes: list[Mensaje]) -> None:
        assert len(mensajes) == 50

    def test_primer_mensaje(self, mensajes: list[Mensaje]) -> None:
        m = mensajes[0]
        assert m.guid == "336557"
        assert m.tema_clave == (
            "https://harrypotterhead.com/foro/gran-bretana/"
            "el-recuerdo-de-lo-que-fuimos-allison-c-mcfill-khanthus-idriswenjellu"
        )
        assert m.autor == "Khanthus Idriswenjellu"
        assert m.autor_perfil_id == "369"
        assert m.seccion == "Gran Bretaña"
        assert m.publicado_en == datetime(2026, 11, 28, 22, 16, 45, tzinfo=UTC)

    def test_titulo_sin_entidades_html(self, mensajes: list[Mensaje]) -> None:
        assert mensajes[0].tema_titulo == (
            "El recuerdo de lo que fuimos | Allison C. McFill & Khanthus Idriswenjellu"
        )

    def test_guids_unicos(self, mensajes: list[Mensaje]) -> None:
        assert len({m.guid for m in mensajes}) == len(mensajes)

    def test_mensajes_del_mismo_tema_comparten_clave(self, mensajes: list[Mensaje]) -> None:
        pase = [m for m in mensajes if "pase-magico-de-noviembre" in m.url]
        assert len(pase) >= 3
        assert len({m.tema_clave for m in pase}) == 1

    def test_todos_tienen_perfil_y_seccion(self, mensajes: list[Mensaje]) -> None:
        assert all(m.autor_perfil_id for m in mensajes)
        assert all(m.seccion for m in mensajes)

    @pytest.mark.parametrize(
        ("url", "clave"),
        [
            ("https://f.example/foro/sec/tema-x/msg9/#msg9", "https://f.example/foro/sec/tema-x"),
            ("https://f.example/index.php?topic=5.msg9#msg9", "5"),
        ],
    )
    def test_clave_tema(self, url: str, clave: str) -> None:
        assert smf.clave_tema(url) == clave

    def test_clave_tema_invalida(self) -> None:
        with pytest.raises(FeedInvalidoError):
            smf.clave_tema("https://f.example/index.php")

    def test_numero_mensaje_desde_id(self) -> None:
        assert smf.numero_mensaje("tag:harrypotterhead.com,2026-11-28:msg=336557") == "336557"


class TestForoactivo:
    @pytest.fixture(scope="class")
    @classmethod
    def mensajes(cls) -> list[Mensaje]:
        return foroactivo.leer(_bytes("foroactivo_rss.xml"), _texto("foroactivo_portada.html"))

    def test_widget_de_la_portada(self) -> None:
        autores = foroactivo.autores_recientes(_texto("foroactivo_portada.html"))
        assert len(autores) == 8
        assert autores["30312"] == "Cosmos"
        assert autores["30309"] == "Duncan Silvestri"
        assert autores["30296"] == "Orión"

    def test_usa_al_ultimo_autor_no_al_creador(self, mensajes: list[Mensaje]) -> None:
        # En el RSS, dc:creator de t3019 es "Aidan Sverak" (creó el tema).
        m = next(m for m in mensajes if m.tema_clave == "3019")
        assert m.autor == "Duncan Silvestri"
        assert m.guid == "30309"
        assert m.seccion == "Ruinas y bosques"
        assert m.publicado_en == datetime(2026, 11, 24, 20, 7, 28, tzinfo=UTC)

    def test_omite_temas_fuera_del_widget(self, mensajes: list[Mensaje]) -> None:
        # El RSS trae 15 temas; solo los 7 que también están en el widget tienen autor conocido
        # (t2721 está en el widget pero no en el RSS).
        assert {m.tema_clave for m in mensajes} == {
            "3111", "3019", "3104", "3061", "3057", "3103", "3091",
        }  # fmt: skip

    def test_clave_tema_con_pagina(self) -> None:
        assert foroactivo.clave_tema("https://x.example/t3061p10-borde-boscoso#30300") == "3061"

    def test_portada_sin_widget(self) -> None:
        with pytest.raises(FeedInvalidoError):
            foroactivo.leer(_bytes("foroactivo_rss.xml"), "<html></html>")


def test_feed_ilegible() -> None:
    with pytest.raises(FeedInvalidoError):
        smf.leer(b"<esto no es xml")


@pytest.mark.parametrize(
    ("url", "titulo"),
    [
        (
            "https://harrypotterhead.com/foro/gran-bretana/el-baile-de-invierno-62303/",
            "El baile de invierno",
        ),
        ("https://harrypotterhead.com/foro/tramas/la-caida/msg336552/#msg336552", "La caida"),
        (
            "https://eternalspiritgods.foroactivo.com/t3019p10-no-quiero-recordarte#30309",
            "No quiero recordarte",
        ),
    ],
)
def test_titulo_desde_url(url: str, titulo: str) -> None:
    from pendientes.feeds.comun import titulo_desde_url

    assert titulo_desde_url(url) == titulo
