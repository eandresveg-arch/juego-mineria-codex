#!/usr/bin/env bash
set -e
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

PORT="${1:-8080}"
echo "============================================================"
echo "  MINERA CERRO GRIS 3D (v4) — Arranque Android (Termux)"
echo "============================================================"
echo "Abre en Chrome (orientación horizontal recomendada):"
echo "  http://127.0.0.1:${PORT}/index.html"
echo ""

if command -v python3 >/dev/null 2>&1; then
  echo "[OK] Iniciando servidor HTTP con python3 en puerto ${PORT}..."
  python3 -m http.server "${PORT}" --bind 0.0.0.0
elif command -v npx >/dev/null 2>&1; then
  echo "[OK] Iniciando servidor HTTP con npx serve en puerto ${PORT}..."
  npx serve -l "${PORT}" .
else
  echo "[ERROR] Instala python en Termux ejecutando: pkg install python"
  exit 1
fi
