#!/usr/bin/env sh
# Arranca la Cartelera MovieLens en Linux o macOS:  ./iniciar.sh
cd "$(dirname "$0")" || exit 1

# Busca el primer Python 3.12 o superior disponible
for p in python3.14 python3.13 python3.12 python3 python; do
  if command -v "$p" >/dev/null 2>&1 && "$p" -c 'import sys; sys.exit(sys.version_info < (3, 12))' 2>/dev/null; then
    exec "$p" iniciar.py "$@"
  fi
done

echo "[ERROR] Hace falta Python 3.12 o superior."
echo "        Instálalo con el gestor de paquetes de tu distribución (por ejemplo: sudo apt install python3.12 python3.12-venv)."
exit 1
