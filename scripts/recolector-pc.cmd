@echo off
rem Recolector de Harrypotterhead desde la PC de casa (Cloudflare bloquea a GitHub).
rem Lo lanza el Programador de tareas cada 30 min mediante recolector-pc.vbs (sin ventana).
setlocal
cd /d "%~dp0.."
if not exist logs mkdir logs
for %%F in (logs\recolector.log) do if %%~zF GTR 1000000 move /y logs\recolector.log logs\recolector.anterior.log >nul
set PYTHONIOENCODING=utf-8
echo ==== %date% %time% >> logs\recolector.log
python -m uv run --env-file .env python -m pendientes.jobs.poll --solo harrypotterhead --sin-telegram >> logs\recolector.log 2>&1
