"""Check-in diario de las 9 p. m. (hora de Bogotá): pregunta si cumplí, con botones.

Uso:  uv run --env-file .env python -m pendientes.jobs.checkin
En GitHub Actions corre a las 03:00 UTC. La respuesta la guarda el recolector.
"""

from __future__ import annotations

import sys
from datetime import UTC, datetime

from pendientes.domain.bot import botones_checkin, dia_local
from pendientes.jobs.bot import resumen_checkin
from pendientes.notify.telegram import Telegram
from pendientes.repo import pendientes as repo
from pendientes.repo.supabase import Supabase


def main() -> int:
    tg = Telegram.desde_entorno()
    if tg is None:
        print("Telegram no está configurado (TELEGRAM_BOT_TOKEN y TELEGRAM_CHAT_ID)")
        return 1
    db = Supabase.desde_entorno()
    ahora = datetime.now(UTC)
    hoy = dia_local(ahora)
    if repo.checkin_de(db, hoy):
        print(f"El check-in del {hoy} ya está respondido")
        return 0
    texto = f"¿Cumpliste hoy con tus pendientes?\n{resumen_checkin(db, ahora)}"
    tg.enviar(texto, botones_checkin(hoy))
    print(f"Check-in del {hoy} enviado")
    return 0


if __name__ == "__main__":
    sys.exit(main())
