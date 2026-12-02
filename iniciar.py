"""Prepara y arranca la Cartelera MovieLens en Linux, macOS o Windows.

    Windows: doble clic en iniciar.bat      Linux/macOS: ./iniciar.sh
    (o directamente: python iniciar.py)

1. Comprueba que Python sea 3.12 o superior (numpy 2.5 no existe para versiones anteriores).
2. Crea el entorno virtual .venv si no existe.
3. Instala requirements.txt, solo la primera vez o cuando el archivo cambie.
4. Si falta web/credenciales.toml, pide un usuario y una contraseña para la web.
5. Arranca la web y abre el navegador en http://localhost:5000.
"""
import getpass
import hashlib
import os
import re
import secrets
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
VENV = RAIZ / '.venv'
PY_VENV = VENV / ('Scripts/python.exe' if os.name == 'nt' else 'bin/python')
REQ = RAIZ / 'requirements.txt'
SELLO = VENV / '.requirements.sha256'  # huella del requirements.txt ya instalado
CRED = RAIZ / 'web' / 'credenciales.toml'
URL = 'http://localhost:5000'


def salir(mensaje):
    print(f'\n[ERROR] {mensaje}', flush=True)
    sys.exit(1)


def paso(texto):
    print(f'\n>> {texto}', flush=True)  # flush: que se vea aunque la salida no sea una terminal


def comprobar_python():
    if sys.version_info < (3, 12):
        salir(f'Tienes Python {sys.version.split()[0]} y hace falta 3.12 o superior.\n'
              '        Windows: instala Python 3.12+ desde https://www.python.org/downloads/ '
              '(marca "Add python.exe to PATH").\n'
              '        Linux: instala python3.12 (o superior) con el gestor de paquetes de tu distribución.')


def crear_venv():
    if PY_VENV.exists():
        return
    paso('Creando el entorno virtual .venv (solo la primera vez)...')
    r = subprocess.run([sys.executable, '-m', 'venv', str(VENV)])
    if r.returncode != 0 or not PY_VENV.exists():
        salir('No se pudo crear .venv. En Debian/Ubuntu instala el módulo con: sudo apt install python3-venv\n'
              '        y borra la carpeta .venv antes de volver a intentarlo.')


def instalar_dependencias():
    huella = hashlib.sha256(REQ.read_bytes()).hexdigest()
    if SELLO.exists() and SELLO.read_text().strip() == huella:
        return
    paso('Instalando dependencias (la primera vez tarda unos minutos)...')
    r = subprocess.run([str(PY_VENV), '-m', 'pip', 'install', '--disable-pip-version-check', '-r', str(REQ)])
    if r.returncode != 0:
        salir('Falló la instalación de dependencias. Revisa tu conexión a internet y vuelve a ejecutar el script.')
    SELLO.write_text(huella)


def crear_credenciales(pedir=input, pedir_clave=getpass.getpass):
    if CRED.exists():
        return
    paso('Crea el usuario para entrar a la web (se guarda solo en este equipo, en web/credenciales.toml).')
    while True:
        usuario = pedir('   Usuario (letras, números, - o _): ').strip()
        if re.fullmatch(r'[A-Za-z0-9_-]{3,32}', usuario):
            break
        print('   Usa entre 3 y 32 caracteres: letras sin tilde, números, - o _.')
    while True:
        clave = pedir_clave('   Contraseña (no se ve al escribir): ')
        if len(clave) < 8:
            print('   La contraseña necesita al menos 8 caracteres.')
        elif clave != pedir_clave('   Repite la contraseña: '):
            print('   Las contraseñas no coinciden. Vuelve a escribirlas.')
        else:
            break
    salt = secrets.token_hex(16)
    h = hashlib.pbkdf2_hmac('sha256', clave.encode(), bytes.fromhex(salt), 200_000).hex()  # mismo formato que web/app.py
    CRED.write_text(f'[auth]\nusuario = "{usuario}"\nsalt = "{salt}"\nhash = "{h}"\n', encoding='utf-8')
    print(f'   Usuario "{usuario}" creado.')


def abrir_navegador_cuando_este_lista():
    for _ in range(240):  # hasta 2 min: la primera vez la web entrena el modelo antes de arrancar
        try:
            urllib.request.urlopen(f'{URL}/api/sesion', timeout=1)
            print(f'\n   Web lista en {URL}  (Ctrl+C en esta ventana para cerrarla)\n', flush=True)
            webbrowser.open(URL)
            return
        except OSError:
            time.sleep(0.5)


def arrancar():
    paso(f'Arrancando la web en {URL} ...')
    threading.Thread(target=abrir_navegador_cuando_este_lista, daemon=True).start()
    try:
        subprocess.run([str(PY_VENV), str(RAIZ / 'web' / 'app.py')], cwd=RAIZ,
                       env=os.environ | {'PYTHONUTF8': '1'})  # UTF-8 también en la consola de Windows
    except KeyboardInterrupt:
        pass
    print('\nWeb cerrada.')


if __name__ == '__main__':
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    comprobar_python()
    crear_venv()
    instalar_dependencias()
    crear_credenciales()
    arrancar()
