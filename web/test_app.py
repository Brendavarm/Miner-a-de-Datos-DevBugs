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

    # Árbol de decisión: el mismo del cuaderno 08 y del informe
    a = p['arbol']
    assert (a['profundidad'], a['hojas'], a['hojas_si'], a['n_train'], a['n_test']) == (6, 64, 34, 80654, 20164)
    assert round(a['test']['exactitud'], 4) == 0.7085 and round(a['test']['auc'], 4) == 0.7809
    assert a['confusion'] == {'vn': 7527, 'fp': 2923, 'fn': 2955, 'vp': 6759}
    assert [r['numero'] for r in a['reglas']] == list(range(1, 65)) and sum(r['casos'] for r in a['reglas']) == a['n_train']
    assert [(e['prob'], e['acierto']) for e in a['ejemplos']] == [(0.824, True), (0.186, True), (0.457, False), (0.62, False)]
    assert all({'id', 'titulo', 'poster'} <= t.keys() for t in p['ticker'])

    # Perfiles en directo: el árbol sobre sus calificaciones de prueba, con los datos que incrusta generar_ensayo.py
    import json, re
    html = c.get('/ensayo').get_data(as_text=True)
    assert 'K-Means' not in html
    e = json.loads(re.search(r'id="replay-data">(.*?)</script>', html, re.S).group(1))
    assert e['prueba'] == a['n_test'] and abs(e['exactitud'] - a['test']['exactitud']) < 1e-9 and len(e['grupos']) == 4
    publico = e['usuarios']   # [persona, grupo, calificaciones, aciertos árbol, aciertos logística, le gustaron, 10 primeras]
    assert len({u[0] for u in publico}) == len(publico) == e['usuarios_evaluados'] and sum(u[2] for u in publico) == e['prueba']
    assert abs(sum(u[3] for u in publico) / e['prueba'] - e['exactitud']) < 1e-6   # la función completa termina en 70,8 %
    assert abs(sum(u[4] for u in publico) / e['prueba'] - e['logit']) < 1e-6
    assert abs(sum(u[2] - u[5] for u in publico) / e['prueba'] - e['base']) < 1e-6
    acierta = lambda x: (x['prob'] > e['umbral']) == (x['real'] >= e['relevante'])
    for g in e['grupos']:
        for caso in g['casos'].values():
            ev = caso['eventos']
            assert len(ev) == caso['n_prueba'] >= 10 and caso['grupo'] == g['grupo']
            assert caso['aciertos'] == sum(map(acierta, ev)) and caso['gustaron'] == sum(x['real'] >= 4 for x in ev)
            assert [x['prob'] for x in ev] == sorted((x['prob'] for x in ev), reverse=True)
            assert all(x['poster'] is None or x['poster'].startswith('/poster/') for x in ev)   # nunca directo a Wikimedia
            assert c.get(f"/api/ensayo/arbol/{caso['usuario']}").get_json() == caso
        t, w = g['casos']['tipico'], g['casos']['peor']
        assert w['aciertos'] / w['n_prueba'] <= t['aciertos'] / t['n_prueba']
    for uid, _, n, aciertos, _, gustaron, primeras in publico[:40]:   # abrir a cualquiera da lo mismo que cuenta la función
        u = c.get(f'/api/ensayo/arbol/{uid}').get_json()
        assert (u['n_prueba'], u['aciertos'], u['gustaron'], u['primeras']) == (n, aciertos, gustaron, primeras)
    assert c.get('/api/ensayo/arbol/99999').status_code == 404

    # Mapa de estrenos: a cada bot le gusta según su nota real o, si no la calificó, según el árbol
    assert c.get('/simulador').status_code == 200
    assert c.get('/api/simulador/99999999').status_code == 404
    peli = c.get('/api/simulador/2571').get_json()
    usuarios = sorted(web.ratings.userId.unique())
    assert len(peli['gusta']) == len(peli['prob']) == len(peli['actividad']) == len(peli['grupo']) == len(usuarios)
    real = web.ratings[web.ratings.movieId == 2571].set_index('userId')['rating']
    assert len(real) == peli['reales'] and all(peli['gusta'][usuarios.index(u)] == int(v >= 4) for u, v in real.items())
    sin_ver = [i for i, u in enumerate(usuarios) if u not in real.index]
    assert all(peli['gusta'][i] == int(peli['prob'][i] > .5) for i in sin_ver) and peli['arbol_gusta'] == sum(peli['gusta'][i] for i in sin_ver)
    assert len(peli['grupos']) == 4 and set(peli['grupo']) <= {0, 1, 2, 3}

    for t in json.loads(c.get('/static/contagio-taquilla.json').get_data(as_text=True)):
        assert c.get(f"/api/simulador/{t['id']}").status_code == 200, t['nombre']
        assert t['unidad'] in ('entradas', 'dolares') and t['fuentes'] and all(p['total'] > 0 and p['boom'] >= 0 for p in t['paises'].values())

    # Explorador (recomendador): las notas de prueba de los 610 usuarios, con la Precision@10 del panel
    assert c.get('/ensayo/explorar').status_code == 200
    assert c.get('/api/ensayo/usuarios/9999').status_code == 404
    res = c.get('/api/ensayo/resumen').get_json()
    todos = [c.get(f'/api/ensayo/usuarios/{u}').get_json() for u in range(1, res['usuarios'] + 1)]
    assert sum(u['prueba'] for u in todos) == res['prueba']
    evaluables = [u['aciertos_top'] / 10 for u in todos if u['evaluable']]
    assert len(evaluables) == p['modelo']['p10_usuarios'] and abs(100 * sum(evaluables) / len(evaluables) - p['modelo']['p10_modelo']) <= 0.05
    assert all(f['poster'] is None or f['poster'].startswith('/poster/') for u in todos[:20] for f in u['filas'])

    # Pósters: la web los sirve desde su caché; sin red responde 503 (la página pone la portada con el título)
    import posters
    original_descargar = posters.descargar
    posters.descargar = lambda mid, esperar=False: None
    con_poster = next(iter(web.POSTERS_WIKI))
    r = c.get(f'/poster/{con_poster}')
    assert r.status_code == 503 and r.headers['Retry-After']
    posters.descargar = original_descargar
    assert c.get('/poster/999999999').status_code == 404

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
        assert all(m['poster'] == f"/poster/{m['id']}" for m in p['mas_vistas'])   # nunca directo a Wikimedia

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
    for r in recs:                                                        # el veredicto sale de la hoja de su regla
        v = r['arbol']
        assert abs(v['prob'] * 100 - v['regla']['gusta_pct']) < 0.06 and v['gusta'] == v['regla']['gusta']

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
