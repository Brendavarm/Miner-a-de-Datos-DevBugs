"""Pósters servidos por la propia web, para que Wikimedia no responda 429 (demasiadas peticiones).

posters.json (lo genera obtener_posters.py) guarda el enlace de Wikimedia de cada película. El navegador
nunca lo usa directamente: pide /poster/<id>, y Flask baja cada imagen una sola vez, de una en una y con
pausas, y la guarda en web/cache_posters/. Si Wikimedia pide esperar (429 con Retry-After), se respeta
la espera y mientras tanto se responde 503: la página muestra la portada con el título y reintenta.

Para tenerlos todos antes de una presentación:  .venv/bin/python web/posters.py [cuántos]
(empieza por las películas más calificadas; se puede cortar y seguir otro día).
"""
import json
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from flask import abort, jsonify, send_file

AQUI = Path(__file__).parent
CACHE = AQUI / 'cache_posters'
UA = {'User-Agent': 'CarteleraMovieLens/1.0 (proyecto academico de mineria de datos)'}
PAUSA = 0.5          # segundos entre dos descargas seguidas
ESPERA_429 = 30      # si Wikimedia no dice cuánto esperar
INTENTOS = 3

_archivo = AQUI / 'posters.json'
ENLACES = {int(k): v for k, v in json.loads(_archivo.read_text()).items()} if _archivo.exists() else {}
_cerrojo = threading.Lock()
_estado = {'ultima': 0.0, 'pausa_hasta': 0.0}


def url_local(mid):
    return f'/poster/{mid}' if mid in ENLACES else None


def ruta(mid):
    return CACHE / f'{mid}{Path(urllib.parse.urlparse(ENLACES[mid]).path).suffix.lower() or ".jpg"}'


def descargar(mid, esperar=False):
    """Deja el póster en la caché. Devuelve la ruta, o None si Wikimedia pide esperar o falla.

    esperar=False (peticiones del navegador): si hay una pausa por 429, responde enseguida sin pedir nada.
    esperar=True (precarga y línea de comandos): duerme lo que pida Wikimedia, fuera del cerrojo.
    """
    archivo = ruta(mid)
    for _ in range(INTENTOS):
        if archivo.exists():
            return archivo
        falta = _estado['pausa_hasta'] - time.monotonic()
        if falta > 0:
            if not esperar:
                return None
            time.sleep(falta)
        with _cerrojo:  # de una en una: las ráfagas son las que provocan el 429
            if archivo.exists():
                return archivo
            if _estado['pausa_hasta'] > time.monotonic():
                continue
            time.sleep(max(0.0, _estado['ultima'] + PAUSA - time.monotonic()))
            try:
                with urllib.request.urlopen(urllib.request.Request(ENLACES[mid], headers=UA), timeout=20) as r:
                    imagen = r.read()
            except urllib.error.HTTPError as e:
                _estado['ultima'] = time.monotonic()
                if e.code not in (429, 503):
                    return None  # 404 u otro: no tiene sentido reintentar
                pedido = e.headers.get('Retry-After', '')
                _estado['pausa_hasta'] = time.monotonic() + (int(pedido) if pedido.isdigit() else ESPERA_429)
                if not esperar:
                    return None
                continue
            except OSError:  # sin red
                _estado['ultima'] = time.monotonic()
                return None
            _estado['ultima'] = time.monotonic()
            CACHE.mkdir(exist_ok=True)
            temporal = archivo.with_suffix('.parcial')
            temporal.write_bytes(imagen)
            temporal.replace(archivo)  # así nunca queda un archivo a medias con el nombre bueno
            return archivo
    return None


def registrar_posters(app):
    @app.get('/poster/<int:mid>')
    def poster(mid):
        if mid not in ENLACES:
            abort(404)
        archivo = descargar(mid)
        if archivo is None:
            resp = jsonify(error='Póster no disponible por ahora.')
            resp.headers['Retry-After'] = str(max(1, int(_estado['pausa_hasta'] - time.monotonic())))
            return resp, 503
        return send_file(archivo, max_age=30 * 24 * 3600)


def precargar(mids):
    """En segundo plano, al arrancar: deja en caché los pósters que más se ven."""
    for mid in mids:
        if mid in ENLACES:
            descargar(mid, esperar=True)


if __name__ == '__main__':
    import pandas as pd
    n = pd.read_csv(AQUI.parent / 'anexo_ml-latest-small' / 'ml-latest-small' / 'ratings.csv').groupby('movieId').size()
    orden = [int(m) for m in n.sort_values(ascending=False).index if int(m) in ENLACES]
    orden = orden[:int(sys.argv[1])] if len(sys.argv) > 1 else orden
    faltan = [m for m in orden if not ruta(m).exists()]
    print(f'{len(orden) - len(faltan)} de {len(orden)} ya están en {CACHE.relative_to(AQUI.parent)}; faltan {len(faltan)}.')
    fallos = 0
    for k, mid in enumerate(faltan, 1):
        fallos += descargar(mid, esperar=True) is None
        if k % 50 == 0 or k == len(faltan):
            print(f'  {k}/{len(faltan)} ({fallos} sin póster)', flush=True)
