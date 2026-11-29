# foro-pendientes

Detecta cuándo me toca responder en mis foros de rol (harrypotterhead y Eternal Spirit Gods), avisa por Telegram, hace un check-in diario a las 9 p. m. (hora de Bogotá; los plazos de los temas van en hora de CDMX) y muestra cómo voy en un dashboard.

## Piezas

| Pieza | Tecnología | Dónde corre |
|---|---|---|
| Lectura de foros, avisos, check-in | Python (`src/pendientes/`) | GitHub Actions (cron) |
| Datos | Supabase Postgres (`supabase/migrations/`) | Supabase |
| Dashboard | Next.js 16 + Tailwind, estilo Carbon (`dashboard/`) | Vercel Hobby |

## Python

```bash
uv sync
uv run pre-commit install
uv run ruff check . && uv run mypy && uv run pytest
```

- `src/pendientes/feeds/` — `smf.py` (Atom) y `foroactivo.py` (RSS + widget de la portada)
- `src/pendientes/domain/reglas.py` — seguir temas, abrir/cerrar pendientes, plazos, atrasados y dormidos (puro, con tests)
- `src/pendientes/repo/` — API REST de Supabase con la secret key (cabecera `apikey`)
- `src/pendientes/jobs/poll.py` — recolector; en GitHub Actions cada 30 min (`.github/workflows/recolector.yml`)
- `tests/fixtures/` — XML y HTML reales de los foros

```bash
uv run --env-file .env python -m pendientes.jobs.poll --seco   # calcula sin guardar
uv run --env-file .env python -m pendientes.jobs.poll          # lee y guarda

uv run --env-file .env python -m pendientes.admin personajes
uv run --env-file .env python -m pendientes.admin agregar "Nombre" --foro harry   # u= se busca en el feed
uv run --env-file .env python -m pendientes.admin agregar "Nombre" --foro eternal
uv run --env-file .env python -m pendientes.admin secciones                       # secciones y su tipo
uv run --env-file .env python -m pendientes.admin asignar "Club de duelos" Duelo
uv run --env-file .env python -m pendientes.admin seguir <enlace del tema> --personaje Kristina
```

También desde el dashboard: **Por clasificar → Agregar un tema a mano** (enlace + personaje). `seguir` es para temas donde ya te tocaba responder antes de registrar al personaje: lo sigue y abre un pendiente desde ahora (`--sin-pendiente` para solo seguirlo). El título sale del enlace; corrígelo en Por clasificar.

**Dónde corre cada foro.** Harrypotterhead está detrás de Cloudflare y bloquea las IP de GitHub (403), así que:
- GitHub Actions lee los demás foros (`--omitir harrypotterhead`) y actualiza los estados.
- La PC de casa lee Harrypotterhead cada 30 min con el Programador de tareas (`\foro-pendientes\Recolector Harrypotterhead`), que lanza `scripts/recolector-pc.vbs` (sin ventana) → `scripts/recolector-pc.cmd`. El registro queda en `logs/recolector.log`. Solo corre con la PC encendida; al encenderla se pone al día (los plazos cuentan desde la fecha del mensaje).

El feed de Harrypotterhead se lee con `limit=255` (unas 33 h de actividad), así un día con la PC apagada no deja mensajes sin leer. Las páginas de los temas piden iniciar sesión, por eso no hay revisión tema por tema.

Un tema se empieza a seguir cuando uno de tus personajes publica en él. En Foroactivo el feed solo muestra el último mensaje de cada tema: un tema donde ya te respondieron antes de registrar al personaje se detecta cuando vuelvas a publicar.

## Dashboard

En producción: **https://foro-pendientes.vercel.app** (Vercel, raíz `dashboard/`, se publica solo con cada push a `main`).

**Telegram.** Los botones y mensajes llegan al instante por webhook a `/api/telegram` (cabecera `X-Telegram-Bot-Api-Secret-Token` = `TELEGRAM_WEBHOOK_SECRET`). Con el webhook activo, el recolector no usa `getUpdates`; solo envía avisos. El check-in de las 9 p. m. lo manda `.github/workflows/checkin.yml`.

En el bot, `/nuevo Título | 48h` anota un pendiente a mano (también `| 3d`, `| 15/12`, `| fin de mes`, o sin plazo). Como no hay tema que lo cierre, sus mensajes traen el botón «Ya lo hice».

`.github/workflows/mantener-activo.yml` hace un commit el día 1 de cada mes: GitHub apaga los crons tras 60 días sin actividad.

```bash
cd dashboard
npm install
npm run dev                 # con Supabase (.env.local, ver .env.example)
DATOS_DEMO=1 npm run demo   # datos de ejemplo, sin Supabase ni login (solo en desarrollo)
npx tsc --noEmit && npx eslint . && npm test && npm run build
```

Páginas: **Pendientes** (`/`), **Por clasificar** (confirmar tipo, nombre y plazo de cada tema nuevo), **Métricas** y **Temas**. Los cálculos están en `dashboard/lib/metricas.ts` (funciones puras, con tests).

## Base de datos

Ejecutar en orden en el SQL Editor de Supabase:
1. `0001_esquema_inicial.sql` — siete tablas y tipos iniciales
2. `0002_seguridad.sql` — RLS sin políticas y permisos revocados a las llaves públicas
3. `0003_permisos_dashboard.sql` — permiso de lectura para la secret key (la usa el dashboard)
4. `0004_recolector.sql` — permiso de escritura para el recolector y los dos foros
5. `0005_clasificacion.sql` — nombre, plazo propio y "clasificado" por tema (bandeja Por clasificar)
6. `0006_telegram.sql` — avisos enviados y estado del bot
7. `0007_feed_255.sql` — feed de Harrypotterhead con 255 mensajes
8. `0008_archivar.sql` — estado "descartado" para pendientes de temas archivados
9. `0009_tipo_mt.sql` — tipo MT (cierre a fin de mes)
10. `0010_inicio_tema.sql` — fecha de inicio del tema: "fin de mes" es el del mes en que empezó
11. `0011_foro_revisado.sql` — hora de la última lectura de cada foro (se ve en Pendientes)
12. `0012_dinamicas_del_foro.sql` — dinámicas del foro: MOD, Item, Nimbus, Lucha, Situación, Misión, Ritual, Caos, Caza y M. Antigua

En GitHub (Settings → Secrets → Actions): `SUPABASE_URL` y `SUPABASE_SECRET_KEY`.

## Secretos

`.env` (Python) y `dashboard/.env.local` (Next.js) quedan fuera del repositorio. En GitHub y Vercel van como secretos/variables. Ninguna contraseña de los foros se guarda.
