"""Pruebas de la web:  .venv/bin/python web/test_app.py"""
import hashlib
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import app as web  # noqa: E402

SALT = '00' * 16
CRED = ('[auth]\nusuario = "prueba"\nsalt = "%s"\nhash = "%s"\n'
        % (SALT, hashlib.pbkdf2_hmac('sha256', b'clave', bytes.fromhex(SALT), 200_000).hex()))


def cliente(tmp):
    web.CREDENCIALES = tmp / 'cred.toml'
    web.CREDENCIALES.write_text(CRED)
    return web.app.test_client()


def probar(tmp):
    c = cliente(tmp)

    p = c.get('/api/publico').get_json()
    assert p['resumen']['ratings'] == 100836 and p['resumen']['usuarios'] == 610
    assert sum(d['n'] for d in p['dist_rating']) == 100836
    assert len(p['mas_vistas']) == 10 and p['modelo']['escalera'][-1]['modelo'] == 'Factorización matricial'
    assert c.get('/').status_code == 200
    assert all({'id', 'titulo', 'poster'} <= t.keys() for t in p['ticker'])

    # Predicciones en directo: página pública con los datos incrustados por generar_ensayo.py
    import json, re
    html = c.get('/ensayo').get_data(as_text=True)
    e = json.loads(re.search(r'id="replay-data">(.*?)</script>', html, re.S).group(1))
    assert e['factores'] == p['modelo']['factores'] and list(e['casos']) == ['mejor', 'tipico', 'peor']
    assert 'perfiles' not in e and 'K-Means' not in html                  # la página ya no usa los clusters
    assert abs(e['p10_global'] * 100 - p['modelo']['p10_modelo']) <= 0.05   # misma Precision@10 que el panel
    for caso in e['casos'].values():
        ev = caso['eventos']
        assert len(ev) == caso['n_prueba'] >= e['k']   # todas sus películas de prueba, no solo el Top-10
        assert caso['aciertos'] == sum(x['real'] >= e['relevante'] for x in ev[:e['k']])
        assert caso['gustaron'] == sum(x['real'] >= e['relevante'] for x in ev)
        assert [x['estimada'] for x in ev] == sorted((x['estimada'] for x in ev), reverse=True)
        assert abs(caso['mae'] - sum(abs(x['real'] - x['estimada']) for x in ev) / len(ev)) < 1e-3
    assert e['casos']['mejor']['mae'] <= e['casos']['tipico']['mae'] <= e['casos']['peor']['mae']
    # Función completa: los 610 usuarios; juntos dan el MAE del modelo y de las referencias
    publico = e['usuarios']
    assert len({u[0] for u in publico}) == len(publico) == p['resumen']['usuarios']
    assert sum(u[1] for u in publico) == e['prueba']
    mae = lambda col: sum(u[1] * u[col] for u in publico) / e['prueba']
    assert abs(mae(2) - e['mae']) < 1e-4 and abs(mae(3) - e['mae_pelicula']) < 1e-4 and abs(mae(4) - e['mae_global']) < 1e-4
    assert mae(2) < mae(3) < mae(4)

    # Simulador de estrenos: una nota por persona, la real cuando existe y si no la estimada por el modelo
    assert c.get('/simulador').status_code == 200
    assert c.get('/api/simulador/99999999').status_code == 404
    peli = c.get('/api/simulador/2571').get_json()
    assert len(peli['notas']) == len(peli['actividad']) == web.ratings.userId.nunique()
    assert all(.5 <= n <= 5 for n in peli['notas'])
    real = web.ratings[web.ratings.movieId == 2571].set_index('userId')['rating']
    usuarios = sorted(web.ratings.userId.unique())
    assert all(peli['notas'][usuarios.index(u)] == v for u, v in real.items()) and len(real) == peli['reales']

    for t in json.loads(c.get('/static/contagio-taquilla.json').get_data(as_text=True)):
        assert c.get(f"/api/simulador/{t['id']}").status_code == 200, t['nombre']
        assert t['unidad'] in ('entradas', 'dolares') and t['fuentes'] and all(p['total'] > 0 and p['boom'] >= 0 for p in t['paises'].values())

    # Explorador: las mismas notas de prueba, para los 610 usuarios
    assert c.get('/ensayo/explorar').status_code == 200
    assert c.get('/api/ensayo/usuarios/9999').status_code == 404
    res = c.get('/api/ensayo/resumen').get_json()
    todos = [c.get(f'/api/ensayo/usuarios/{u}').get_json() for u in range(1, res['usuarios'] + 1)]
    assert sum(u['prueba'] for u in todos) == res['prueba']
    evaluables = [u['aciertos_top'] / e['k'] for u in todos if u['evaluable']]
    assert abs(sum(evaluables) / len(evaluables) - e['p10_global']) < 1e-9
    for caso in e['casos'].values():
        filas = todos[caso['usuario'] - 1]['filas']
        assert [(f['id'], f['generos'], f['poster'], f['real']) for f in filas] == \
               [(x['movie_id'], x['generos'], x['poster'], x['real']) for x in caso['eventos']]
    for uid, n, mae_u, *_ in publico:       # abrir a cualquiera da lo mismo que cuenta la función
        u = todos[uid - 1]
        assert u['prueba'] == n and abs(sum(abs(f['real'] - f['estimada']) for f in u['filas']) / n - mae_u) < 1e-3

    # presentación de una película (pública), sin salir a internet
    llamadas = []
    original = web.buscar_sinopsis
    web.buscar_sinopsis = lambda tt: llamadas.append(tt) or {'texto': 'Resumen.', 'idioma': 'es', 'url': 'https://es.wikipedia.org/wiki/X'}
    web.SINOPSIS.pop(356, None)
    f = c.get('/api/pelicula/356').get_json()
    assert f['titulo'] == 'Forrest Gump' and f['puesto'] == 1 and f['sinopsis']['texto'] == 'Resumen.'
    assert 'vietnam' in f['etiquetas'] and llamadas == ['tt0109830']
    c.get('/api/pelicula/356')
    assert len(llamadas) == 1                                             # el resumen queda en caché
    web.buscar_sinopsis = lambda tt: (_ for _ in ()).throw(TimeoutError('sin red'))
    web.SINOPSIS.pop(1, None)
    assert c.get('/api/pelicula/1').get_json()['sinopsis'] is None        # sin Wikipedia la ficha sigue saliendo
    web.buscar_sinopsis = original
    assert c.get('/api/pelicula/999999').status_code == 404
    if web.POSTERS:                                                       # con posters.json generado
        assert all(m['poster'] == f"/poster/{m['id']}" for m in p['mas_vistas'])
        import io, tempfile                                               # el póster se baja una vez y queda en disco
        cache, abrir, pedidos = web.CACHE_POSTERS, web.urllib.request.urlopen, []
        web.CACHE_POSTERS = Path(tempfile.mkdtemp())
        web.urllib.request.urlopen = lambda req, timeout: pedidos.append(req.full_url) or io.BytesIO(b'imagen')
        mid = p['mas_vistas'][0]['id']
        assert c.get(f'/poster/{mid}').data == b'imagen' and c.get(f'/poster/{mid}').data == b'imagen'
        assert pedidos == [web.POSTERS_WIKI[mid]]
        web.urllib.request.urlopen = lambda req, timeout: (_ for _ in ()).throw(OSError('429'))
        otro = p['mas_vistas'][1]['id']
        assert c.get(f'/poster/{otro}').status_code == 503                # sin Wikimedia, la portada con el título
        web.CACHE_POSTERS, web.urllib.request.urlopen = cache, abrir
        assert c.get('/poster/999999').status_code == 404

    assert c.get('/api/recomendar/1').status_code == 401                 # privado sin sesión
    assert c.post('/api/login', json={'usuario': 'prueba', 'clave': 'mala'}).status_code == 401
    assert c.post('/api/login', json={}).status_code == 400
    assert c.post('/api/login', json={'usuario': 'prueba', 'clave': 'clave'}).status_code == 200
    assert c.get('/api/sesion').get_json()['usuario'] == 'prueba'

    assert c.get('/api/recomendar/99999').status_code == 404
    d = c.get('/api/recomendar/414').get_json()
    recs = d['recomendaciones']
    vistas = set(web.ratings.loc[web.ratings.userId == 414, 'movieId'])
    assert len(recs) == web.N_RECS and not vistas & {r['id'] for r in recs}   # nunca recomienda lo ya visto
    assert all(r['n'] >= web.MIN_RATINGS_RECOMENDABLE for r in recs)
    assert [r['prediccion'] for r in recs] == sorted((r['prediccion'] for r in recs), reverse=True)

    anim = c.get('/api/recomendar/414?genero=Animation').get_json()['recomendaciones']
    assert anim and all('Animation' in r['generos'] for r in anim)

    c.post('/api/logout')
    assert c.get('/api/recomendar/414').status_code == 401

    web.FALLOS.clear()                                                    # bloqueo tras muchos fallos
    for _ in range(web.MAX_FALLOS):
        assert c.post('/api/login', json={'usuario': 'prueba', 'clave': 'mala'}).status_code == 401
    assert c.post('/api/login', json={'usuario': 'prueba', 'clave': 'clave'}).status_code == 429
    web.FALLOS.clear()


if __name__ == '__main__':
    import tempfile
    original = web.CREDENCIALES
    with tempfile.TemporaryDirectory() as t:
        probar(Path(t))
    web.CREDENCIALES = original
    print('OK')
