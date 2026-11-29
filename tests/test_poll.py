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
