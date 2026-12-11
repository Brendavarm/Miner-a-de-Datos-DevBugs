"""Cartelera MovieLens: panel público del dataset + recomendaciones privadas.

Recomienda con el modelo del proyecto (factorización matricial de
modelo/scripts/03b_mf_numpy.py). Si el modelo no existe, lo entrena al arrancar (~15 s).

Uso, desde la raíz del repo:  .venv/bin/python web/app.py   →  http://localhost:5000
"""
import collections
import functools
import hashlib
import hmac
import json
import secrets
import subprocess
import sys
import threading
import time
import tomllib
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np
import pandas as pd
from flask import Flask, abort, jsonify, request, send_file, send_from_directory, session

from contagio import registrar_contagio
from explorador_ensayo import registrar_explorador

RAIZ = Path(__file__).resolve().parent.parent
DATOS = RAIZ / 'datos' / 'ml-latest-small'
RESULTADOS = RAIZ / 'modelo' / 'resultados'
CREDENCIALES = Path(__file__).parent / 'credenciales.toml'
MIN_RATINGS_RECOMENDABLE = 10  # con menos votos la predicción de una película es poco fiable
N_RECS = 10  # mismo tamaño de lista que la Precision@10 de 03c_antes_despues.py


# ── Carga de datos ───────────────────────────────────────────
movies = pd.read_csv(DATOS / 'movies.csv')
ratings = pd.read_csv(DATOS / 'ratings.csv')
tags = pd.read_csv(DATOS / 'tags.csv')
links = pd.read_csv(DATOS / 'links.csv')

movies['year'] = pd.to_numeric(movies['title'].str.extract(r'\((\d{4})\)\s*$')[0], errors='coerce')
movies['titulo'] = (movies['title'].str.replace(r'\s*\(\d{4}\)\s*$', '', regex=True)
                    .str.replace(r'^(.*?), (The|A|An)( \(.*\))?$', r'\2 \1\3', regex=True))  # "Shining, The" → "The Shining"
movies['lista_generos'] = movies['genres'].apply(
    lambda g: [] if g == '(no genres listed)' else g.split('|'))
stats = ratings.groupby('movieId')['rating'].agg(n='size', media='mean')
movies = movies.merge(stats, left_on='movieId', right_index=True, how='left').merge(links, on='movieId', how='left')
movies['n'] = movies['n'].fillna(0).astype(int)
movies = movies.set_index('movieId', drop=False).rename_axis(None)  # sin nombre: evita choques en merge
# Pósters de Wikipedia generados por web/obtener_posters.py; sin el archivo la web usa portadas tipográficas
_posters = Path(__file__).parent / 'posters.json'
POSTERS_WIKI = {int(k): v for k, v in json.loads(_posters.read_text()).items()} if _posters.exists() else {}
# El navegador los pide a /poster/<id>: si los pidiera a Wikimedia directamente, una página con muchos
# pósters recibe 429 (demasiadas peticiones). Flask baja cada uno una vez y lo guarda en disco.
POSTERS = {mid: f'/poster/{mid}' for mid in POSTERS_WIKI}
CACHE_POSTERS = Path(__file__).parent / 'cache_posters'
_bajando_poster = threading.Lock()


def ficha(mid):
    m = movies.loc[mid]
    return {'id': int(mid), 'titulo': m['titulo'], 'anio': None if pd.isna(m['year']) else int(m['year']),
            'generos': m['lista_generos'], 'n': int(m['n']),
            'media': None if pd.isna(m['media']) else round(float(m['media']), 2),
            'imdb': None if pd.isna(m['imdbId']) else f"https://www.imdb.com/title/tt{int(m['imdbId']):07d}/",
            'poster': POSTERS.get(int(mid))}


def tramos(serie, cortes, etiquetas):
    c = pd.cut(serie, cortes, labels=etiquetas, right=True).value_counts().reindex(etiquetas)
    return [{'tramo': k, 'n': int(v)} for k, v in c.items()]


def construir_publico():
    fechas = pd.to_datetime(ratings['timestamp'], unit='s')
    por_genero = movies[['movieId', 'lista_generos']].explode('lista_generos').dropna()
    r_gen = ratings.merge(por_genero, on='movieId')
    generos = (r_gen.groupby('lista_generos')['rating'].agg(ratings='size', media='mean')
               .join(por_genero.groupby('lista_generos').size().rename('peliculas'))
               .sort_values('peliculas', ascending=False))
    decadas = (movies['year'].dropna() // 10 * 10).astype(int).value_counts().sort_index()
    C = ratings['rating'].mean()
    m50 = movies[movies['n'] >= 50]
    bayes = (m50['n'] * m50['media'] + 50 * C) / (m50['n'] + 50)  # media bayesiana: no premia pocos votos
    por_usuario = ratings.groupby('userId').size()
    top_tags = tags['tag'].str.strip().str.lower().value_counts().head(30)
    n_cal = ratings['movieId'].nunique()

    modelo = {}
    try:
        base = json.loads((RESULTADOS / 'baselines.json').read_text())
        mf = json.loads((RESULTADOS / 'mf_numpy.json').read_text())
        ad = json.loads((RESULTADOS / 'antes_despues.json').read_text())
        escalera = [{'modelo': k.split('. ', 1)[1], 'rmse': round(v['rmse'], 4), 'mae': round(v['mae'], 4)}
                    for k, v in base.items() if k[0].isdigit()]
        escalera.append({'modelo': 'Factorización matricial', 'rmse': round(mf['rmse'], 4),
                         'mae': round(mf['mae'], 4)})
        modelo = {'escalera': escalera, 'factores': mf['k'], 'epoca': mf['mejor_epoca'],
                  'p10_modelo': round(ad['p10_modelo'] * 100, 1),
                  'p10_popularidad': round(ad['p10_popularidad'] * 100, 1), 'p10_usuarios': ad['n_usuarios'],
                  'n_train': base['_config']['n_train'], 'n_test': base['_config']['n_test']}
    except (OSError, KeyError, json.JSONDecodeError):
        pass

    return {
        'resumen': {
            'usuarios': int(ratings['userId'].nunique()), 'peliculas': len(movies),
            'peliculas_calificadas': int(n_cal), 'ratings': len(ratings), 'tags': len(tags),
            'generos': len(generos), 'media': round(float(C), 2),
            'densidad': round(len(ratings) / (ratings['userId'].nunique() * n_cal) * 100, 2),
            'desde': int(fechas.dt.year.min()), 'hasta': int(fechas.dt.year.max()),
            'min_por_usuario': int(por_usuario.min()), 'mediana_por_usuario': float(por_usuario.median()),
            'sin_tags': int((tags.groupby('movieId').size().reindex(movies.index).isna()).sum()),
        },
        'dist_rating': [{'rating': float(k), 'n': int(v)}
                        for k, v in ratings['rating'].value_counts().sort_index().items()],
        'por_anio': [{'anio': int(k), 'n': int(v)} for k, v in fechas.dt.year.value_counts().sort_index().items()],
        'generos': [{'genero': g, 'peliculas': int(r.peliculas), 'ratings': int(r.ratings), 'media': round(r.media, 2)}
                    for g, r in generos.iterrows()],
        'decadas': [{'decada': f'{k}s', 'peliculas': int(v)} for k, v in decadas.items()],
        'mas_vistas': [ficha(i) for i in movies.nlargest(10, 'n').index],
        'mejor_valoradas': [ficha(i) | {'bayes': round(float(bayes[i]), 2)} for i in bayes.nlargest(10).index],
        'actividad_usuarios': tramos(por_usuario, [0, 49, 99, 249, 499, 999, 10**6],
                                     ['20–49', '50–99', '100–249', '250–499', '500–999', '1000+']),
        'actividad_peliculas': tramos(movies.loc[movies['n'] > 0, 'n'], [0, 1, 5, 20, 50, 100, 10**6],
                                      ['1', '2–5', '6–20', '21–50', '51–100', '100+']),
        'tags': [{'tag': k, 'n': int(v)} for k, v in top_tags.items()],
        'ticker': [ficha(i) for i in movies.nlargest(24, 'n').index],
        'modelo': modelo,
    }


# ── Modelo de recomendación ──────────────────────────────────
# Se entrena si falta el modelo o si es más viejo que los scripts o los datos
# (por ejemplo, tras un git pull que cambia la configuración del modelo).
_modelo = RESULTADOS / 'modelo_mf.npz'
_fuentes = [*(RAIZ / 'modelo/scripts').glob('*.py'), DATOS / 'ratings.csv']
if not _modelo.exists() or _modelo.stat().st_mtime < max(f.stat().st_mtime for f in _fuentes):
    print('Entrenando el modelo del proyecto (falta o está desactualizado)...', flush=True)
    subprocess.run([sys.executable, str(RAIZ / 'modelo/scripts/00_entrenar_todo.py')], check=True)
mf = np.load(RESULTADOS / 'modelo_mf.npz', allow_pickle=True)
P, Q, bu, bi, mu = mf['P'], mf['Q'], mf['bu'], mf['bi'], float(mf['mu'])
u_idx = {int(u): i for i, u in enumerate(mf['users'])}
items = mf['items'].astype(int)
Q_norm = Q / np.maximum(np.linalg.norm(Q, axis=1, keepdims=True), 1e-9)
n_item = movies.loc[items, 'n'].to_numpy()
generos_item = movies.loc[items, 'lista_generos'].tolist()
PUBLICO = construir_publico()


def recomendar(uid, genero=None, n=N_RECS):
    u = u_idx[uid]
    propias = ratings[ratings['userId'] == uid]
    vistas = set(propias['movieId'])
    score = mu + bu[u] + bi + Q @ P[u]
    pred = np.clip(score, 0.5, 5.0)  # se ordena por score: con el recorte muchas empatarían en 5.0
    ok = (n_item >= MIN_RATINGS_RECOMENDABLE) & ~np.isin(items, list(vistas))
    if genero:
        ok &= np.array([genero in g for g in generos_item])
    cand = np.flatnonzero(ok)
    top = cand[np.argsort(-score[cand])[:n]]

    # "Porque te gustó X": la película favorita del usuario más parecida en el espacio latente
    gustadas = propias[propias['rating'] >= 4]['movieId']
    pos = {m: i for i, m in enumerate(items)}
    g_idx = np.array([pos[m] for m in gustadas if m in pos], dtype=int)
    recs = []
    for i in top:
        r = ficha(int(items[i])) | {'prediccion': round(float(pred[i]), 2)}
        if g_idx.size:
            sims = Q_norm[g_idx] @ Q_norm[i]
            r['porque'] = movies.loc[int(items[g_idx[sims.argmax()]]), 'titulo']
        recs.append(r)

    favs = propias.merge(movies[['n']], left_on='movieId', right_index=True).sort_values(
        ['rating', 'n'], ascending=False).head(6)
    gen = propias.merge(movies[['lista_generos']], left_on='movieId', right_index=True).explode('lista_generos')
    gen_top = (gen['lista_generos'].value_counts(normalize=True) * 100).head(5)
    return {
        'usuario': uid,
        'perfil': {'ratings': len(propias), 'media': round(float(propias['rating'].mean()), 2),
                   'desde': int(pd.to_datetime(propias['timestamp'].min(), unit='s').year),
                   'generos': [{'genero': g, 'pct': round(float(p), 1)} for g, p in gen_top.items()],
                   'favoritas': [ficha(int(m)) | {'nota': float(r)} for m, r in zip(favs['movieId'], favs['rating'])]},
        'recomendaciones': recs,
    }


# ── Web ──────────────────────────────────────────────────────
app = Flask(__name__, static_folder='static', static_url_path='/static')
app.secret_key = secrets.token_hex(32)  # las sesiones se cierran al reiniciar el servidor
app.config.update(SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE='Lax')


def estimar_todos(mid):  # la nota que el modelo da a una película para cada usuario, en el orden de u_idx
    j = np.searchsorted(items, mid)
    return np.clip(mu + bu + bi[j] + P @ Q[j], 0.5, 5.0)


def predecir_prueba(uid, mids):
    u = u_idx[uid]
    ii = np.searchsorted(items, mids)
    return np.clip(mu + bu[u] + bi[ii] + Q[ii] @ P[u], 0.5, 5.0)


registrar_explorador(app, movies, ratings, json.loads((RESULTADOS / 'mf_numpy.json').read_text()),
                     predecir_prueba, MIN_RATINGS_RECOMENDABLE, N_RECS, POSTERS)
registrar_contagio(app, ratings, estimar_todos, ficha, u_idx)


def clave_valida(usuario, clave):
    try:
        cfg = tomllib.loads(CREDENCIALES.read_text())['auth']
    except (OSError, KeyError, tomllib.TOMLDecodeError):
        return False
    h = hashlib.pbkdf2_hmac('sha256', clave.encode(), bytes.fromhex(cfg['salt']), 200_000).hex()
    return (hmac.compare_digest(usuario.encode(), cfg['usuario'].encode())
            & hmac.compare_digest(h.encode(), cfg['hash'].encode()))


FALLOS = collections.deque()  # instantes de los intentos fallidos recientes
MAX_FALLOS, VENTANA_FALLOS = 10, 600  # 10 fallos en 10 min bloquean el login hasta que caduquen


def requiere_sesion(f):
    @functools.wraps(f)
    def envuelta(*a, **kw):
        if 'usuario' not in session:
            return jsonify(error='Inicia sesión para ver las recomendaciones.'), 401
        return f(*a, **kw)
    return envuelta


@app.get('/')
def inicio():
    return send_from_directory(app.static_folder, 'index.html')


@app.get('/ensayo')
def ensayo():
    # Predicciones en directo: página autónoma con los datos incrustados (los genera web/generar_ensayo.py)
    return send_from_directory(app.static_folder, 'ensayo.html')


@app.get('/ensayo/explorar')
def explorar_ensayo():
    return send_from_directory(app.static_folder, 'explorador-ensayo.html')


@app.get('/simulador')
def simulador():
    return send_from_directory(app.static_folder, 'contagio.html')


@app.get('/api/publico')
def publico():
    return jsonify(PUBLICO)


SINOPSIS = {}  # movieId → resumen ya consultado (solo se guardan las respuestas que funcionaron)
UA_WIKI = {'User-Agent': 'CarteleraMovieLens/1.0 (proyecto academico de mineria de datos)'}


def _json(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA_WIKI), timeout=15) as r:
        return json.load(r)


@app.get('/poster/<int:mid>')
def poster(mid):
    url = POSTERS_WIKI.get(mid)
    if not url:
        abort(404)
    archivo = CACHE_POSTERS / f'{mid}{Path(urllib.parse.urlparse(url).path).suffix.lower()}'
    if not archivo.exists():
        with _bajando_poster:  # de uno en uno: a las ráfagas Wikimedia responde 429
            if not archivo.exists():
                try:
                    with urllib.request.urlopen(urllib.request.Request(url, headers=UA_WIKI), timeout=20) as r:
                        imagen = r.read()
                except Exception as e:  # sin red o con límite: la página muestra la portada con el título
                    app.logger.warning('Póster %s no disponible: %s', mid, e)
                    return jsonify(error='Póster no disponible.'), 503
                CACHE_POSTERS.mkdir(exist_ok=True)
                temporal = archivo.with_suffix('.parcial')
                temporal.write_bytes(imagen)
                temporal.replace(archivo)
    return send_file(archivo, max_age=30 * 24 * 3600)


def buscar_sinopsis(imdb):
    """Primeras frases del artículo de Wikipedia de la película: en español si existe, si no en inglés."""
    q = f'''SELECT ?lang ?art WHERE {{ ?item wdt:P345 "{imdb}" . ?art schema:about ?item ; schema:isPartOf ?wiki .
            VALUES (?wiki ?lang) {{ (<https://es.wikipedia.org/> "es") (<https://en.wikipedia.org/> "en") }} }}'''
    filas = _json('https://query.wikidata.org/sparql?format=json&' + urllib.parse.urlencode({'query': q}))
    arts = {b['lang']['value']: b['art']['value'] for b in filas['results']['bindings']}
    for lang in ('es', 'en'):
        if lang not in arts:
            continue
        titulo = urllib.parse.unquote(arts[lang].rsplit('/', 1)[1]).replace('_', ' ')
        r = _json(f'https://{lang}.wikipedia.org/w/api.php?' + urllib.parse.urlencode({
            'action': 'query', 'prop': 'extracts', 'exintro': 1, 'explaintext': 1, 'exsentences': 4,
            'titles': titulo, 'redirects': 1, 'format': 'json', 'formatversion': 2}))
        texto = (r['query']['pages'][0].get('extract') or '').strip()
        if texto:
            return {'texto': texto, 'idioma': lang, 'url': arts[lang]}
    return None


def cargar_sinopsis(mid):
    imdb = movies.at[mid, 'imdbId']
    if mid in SINOPSIS or pd.isna(imdb):
        return
    try:
        SINOPSIS[mid] = buscar_sinopsis(f'tt{int(imdb):07d}')
    except Exception as e:  # Wikipedia caída o límite de peticiones: se muestra la ficha sin resumen
        app.logger.warning('Sin resumen para %s: %s', mid, e)


@app.get('/api/pelicula/<int:mid>')
def api_pelicula(mid):
    if mid not in movies.index:
        return jsonify(error=f'No existe la película {mid}.'), 404
    datos = ficha(mid)
    etiquetas = tags.loc[tags['movieId'] == mid, 'tag'].str.strip().str.lower().value_counts().head(8)
    datos['etiquetas'] = list(etiquetas.index)
    datos['puesto'] = int((movies['n'] > movies.at[mid, 'n']).sum()) + 1  # puesto por número de calificaciones
    cargar_sinopsis(mid)
    datos['sinopsis'] = SINOPSIS.get(mid)
    return jsonify(datos)


def precargar_sinopsis():
    """Resúmenes de la cinta de la portada, para que la presentación se abra al instante."""
    for p in PUBLICO['ticker']:
        cargar_sinopsis(p['id'])
        time.sleep(0.5)


@app.get('/api/sesion')
def sesion():
    return jsonify(usuario=session.get('usuario'))


@app.post('/api/login')
def login():
    datos = request.get_json(silent=True) or {}
    usuario, clave = str(datos.get('usuario', '')).strip(), str(datos.get('clave', ''))
    if not usuario or not clave:
        return jsonify(error='Escribe tu usuario y tu contraseña.'), 400
    # Límite global (no por IP: detrás de un túnel todas las peticiones llegan desde localhost)
    ahora = time.monotonic()
    while FALLOS and ahora - FALLOS[0] > VENTANA_FALLOS:
        FALLOS.popleft()
    if len(FALLOS) >= MAX_FALLOS:
        espera = int(VENTANA_FALLOS - (ahora - FALLOS[0])) + 1
        return jsonify(error=f'Demasiados intentos fallidos. Vuelve a intentarlo en {espera} s.'), 429
    if not clave_valida(usuario, clave):
        FALLOS.append(ahora)
        return jsonify(error='El usuario o la contraseña no coinciden. Si no lo recuerdas, borra web/credenciales.toml y vuelve a ejecutar iniciar.bat o iniciar.sh.'), 401
    session['usuario'] = usuario
    return jsonify(usuario=usuario)


@app.post('/api/logout')
def logout():
    session.clear()
    return jsonify(ok=True)


@app.get('/api/usuarios')
@requiere_sesion
def usuarios():
    n = ratings.groupby('userId').size()
    return jsonify([{'id': int(u), 'ratings': int(c)} for u, c in n.items()])


@app.get('/api/recomendar/<int:uid>')
@requiere_sesion
def api_recomendar(uid):
    if uid not in u_idx:
        return jsonify(error=f'No existe el usuario {uid}. Elige uno entre 1 y {max(u_idx)}.'), 404
    genero = request.args.get('genero') or None
    return jsonify(recomendar(uid, genero))


if __name__ == '__main__':
    threading.Thread(target=precargar_sinopsis, daemon=True).start()
    app.run(port=5000)
