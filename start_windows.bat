@echo off
title Minera Cerro Gris 3D — Servidor Local (v4)
cd /d "%~dp0"
echo ============================================================
echo   MINERA CERRO GRIS 3D (v4) — Arranque Local Windows
echo ============================================================
echo.

where python >nul 2>nul
if %errorlevel%==0 (
  echo [OK] Python detectado. Iniciando servidor en http://localhost:8080/index.html
  start "" "http://localhost:8080/index.html"
  python -m http.server 8080
  goto :end
)

where py >nul 2>nul
if %errorlevel%==0 (
  echo [OK] Python Launcher detectado. Iniciando servidor en http://localhost:8080/index.html
  start "" "http://localhost:8080/index.html"
  py -m http.server 8080
  goto :end
)

where npx >nul 2>nul
if %errorlevel%==0 (
  echo [OK] Node.js/npx detectado. Iniciando servidor en http://localhost:8080/index.html
  start "" "http://localhost:8080/index.html"
  npx serve -l 8080 .
  goto :end
)

echo [ERROR] No se encontro Python ni Node.js en el sistema.
echo Instala Python 3 (python.org) o Node.js (nodejs.org) y vuelve a ejecutar este script.
pause
:end
