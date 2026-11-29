from pendientes.domain.modelos import Foro
from pendientes.jobs.poll import filtrar, portada

HPH = Foro(1, "Harrypotterhead", "smf", "https://harrypotterhead.com/foro/index.php?action=.xml")
ESG = Foro(2, "Eternal Spirit Gods", "foroactivo", "https://eternalspiritgods.foroactivo.com/rss")


def test_filtrar() -> None:
    assert filtrar([HPH, ESG]) == [HPH, ESG]
    assert filtrar([HPH, ESG], solo="harry") == [HPH]
    assert filtrar([HPH, ESG], omitir="Harry") == [ESG]
    assert filtrar([HPH, ESG], solo="harry, eternal") == [HPH, ESG]
    assert filtrar([HPH, ESG], solo="harry", omitir="harry") == []


def test_portada() -> None:
    assert portada(ESG.url_feed) == "https://eternalspiritgods.foroactivo.com/"


def test_clave_de_enlace_coincide_con_la_del_feed() -> None:
    from pendientes.admin import clave_de_enlace, foro_de_enlace

    base = "https://harrypotterhead.com/foro/tramas/el-ultimo-juego"
    assert foro_de_enlace([HPH, ESG], base + "/") == HPH
    assert clave_de_enlace(HPH, base + "/") == base
    assert clave_de_enlace(HPH, base + "/msg336552/#msg336552") == base
    assert clave_de_enlace(HPH, base + "/20/") == base
    assert clave_de_enlace(ESG, "https://eternalspiritgods.foroactivo.com/t3019p10-x#1") == "3019"
