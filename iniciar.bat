@echo off
rem Arranca la Cartelera MovieLens en Windows: doble clic en este archivo.
setlocal
cd /d "%~dp0"
set PYTHONUTF8=1

rem "py" es el lanzador que instala python.org; elige la version mas nueva de Python 3
where py >/dev/null 2>nul
if %errorlevel%==0 (
  py -3 iniciar.py %*
) else (
  python --version >/dev/null 2>nul
  if errorlevel 1 (
    echo [ERROR] No se encontro Python.
    echo         Instala Python 3.12 o superior desde https://www.python.org/downloads/
    echo         y marca la casilla "Add python.exe to PATH" durante la instalacion.
    pause
    exit /b 1
  )
  python iniciar.py %*
)

rem Si algo fallo, deja la ventana abierta para leer el mensaje
if errorlevel 1 pause
