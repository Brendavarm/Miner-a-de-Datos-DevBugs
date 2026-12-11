"""Genera los datos del ensayo «Predicciones en directo» y los incrusta en web/static/ensayo.html.

Uso, desde la raíz del repositorio y con el modelo entrenado:
    python modelo/scripts/00_entrenar_todo.py
    python web/generar_ensayo.py

Qué hace:
- Repite la partición temporal de 03c_antes_despues.py (modelo/scripts/particion.py) y, para cada usuario
  con al menos 10 notas en prueba, ordena esas películas por la nota que predice el modelo
  y cuenta cuántas de las 10 primeras tenían 4 estrellas o más en la realidad. La página recibe la
  lista completa de los usuarios elegidos, no solo el Top-10.
- Comprueba que el promedio coincide con la Precision@10 de antes_despues.json.
- Calcula el error medio (MAE) de cada uno de los 610 usuarios en sus notas futuras con el modelo,
  con la media por película (popularidad) y con la media global, y comprueba que, juntando a todos,
  da el MAE de mf_numpy.json y de baselines.json.
- Elige tres casos con una regla fija, entre los usuarios con 10 notas en prueba o más:
    mejor:  MAE más bajo.
    típico: MAE más cercano a la mediana de los 610 usuarios.
    peor:   MAE más alto.
  Si empatan, más películas en prueba y después el userId menor.
- Para la función completa guarda a los 610 usuarios, en un orden sorteado con la semilla del
  modelo: cuántas notas tiene en prueba y su MAE con el modelo, la popularidad y la media global.
- Guarda el resultado dentro de ensayo.html (bloque <script id="replay-data">), así la página
  funciona servida por Flask y también abierta como archivo, sin conexión.

Basado en el generador del ensayo que preparó el equipo (DevBugs_generar_replay.py).
"""
import hashlib
import json
import re
import subprocess
from pathlib import Path

import sys

import numpy as np
import pandas as pd

RAIZ = Path(__file__).resolve().parent.parent
DATOS = RAIZ / 'datos' / 'ml-latest-small'
RESULTADOS = RAIZ / 'modelo' / 'resultados'
PAGINA = Path(__file__).parent / 'static' / 'ensayo.html'
POSTERS = Path(__file__).parent / 'posters.json'
sys.path.insert(0, str(RAIZ / 'modelo' / 'scripts'))
from particion import particion  # noqa: E402  la misma del entrenamiento

TOP_K = 10
RELEVANTE = 4.0
MIN_PRUEBA = 10  # mismo criterio de usuarios elegibles que 03c_antes_despues.py
VOTOS_POPULAR = 50  # popularidad de 03c_antes_despues.py: mejor promedio entre las de 50 votos o más


def generar():
    protocolo = json.loads((RESULTADOS / 'mf_numpy.json').read_text(encoding='utf-8'))
    huella = hashlib.sha256((DATOS / 'ratings.csv').read_bytes()).hexdigest()
    if protocolo.get('sha256_ratings') != huella:
        raise SystemExit('ratings.csv no es el mismo con el que se entrenó el modelo: vuelve a entrenar.')

    ratings = pd.read_csv(DATOS / 'ratings.csv')
    titulos = pd.read_csv(DATOS / 'movies.csv').set_index('movieId')
    posters = json.loads(POSTERS.read_text(encoding='utf-8')) if POSTERS.exists() else {}

    # misma partición temporal que 03a/03b/03c
    i_tr, i_te = particion(ratings)
    prueba = ratings.loc[i_te]
    votos = ratings.loc[i_tr].groupby('movieId')['rating'].agg(['size', 'mean'])
    popularidad = votos['mean'].where(votos['size'] >= VOTOS_POPULAR)
    if len(prueba) != protocolo['particion']['test']:
        raise SystemExit('El tamaño de la prueba no coincide con el del entrenamiento.')
    entrenamiento = set(ratings.loc[i_tr][['userId', 'movieId']].itertuples(index=False, name=None))
    mu_tr = ratings.loc[i_tr, 'rating'].mean()
    media_pelicula = prueba['movieId'].map(votos['mean']).fillna(mu_tr)  # igual que 03a_baselines.py

    with np.load(RESULTADOS / 'modelo_mf.npz', allow_pickle=True) as m:
        P, Q, bu, bi, mu = m['P'], m['Q'], m['bu'], m['bi'], float(m['mu'])
        if P.shape[1] != protocolo['k']:
            raise SystemExit('El modelo guardado no coincide con mf_numpy.json: vuelve a entrenar.')
        pos_u = {int(u): i for i, u in enumerate(m['users'])}
        pos_i = {int(i): j for j, i in enumerate(m['items'])}

    # Error de cada usuario en sus notas futuras: modelo, media por película y media global
    errores = {}
    for uid, filas in prueba.groupby('userId'):
        ii = np.array([pos_i[int(mid)] for mid in filas['movieId']])
        u = pos_u[int(uid)]
        estimada = np.clip(mu + bu[u] + bi[ii] + Q[ii] @ P[u], 0.5, 5.0)
        real = filas['rating'].to_numpy()
        errores[int(uid)] = [len(filas)] + [float(np.abs(real - x).mean()) for x in
                                            (estimada, media_pelicula.loc[filas.index].to_numpy(), mu_tr)]
    base = json.loads((RESULTADOS / 'baselines.json').read_text(encoding='utf-8'))
    lineas = {'modelo': (1, protocolo['mae']), 'pelicula': (2, base['3. Media por pelicula']['mae']),
              'global': (3, base['1. Media global']['mae'])}
    n_total = sum(e[0] for e in errores.values())
    mae = {}
    for nombre, (col, oficial) in lineas.items():
        mae[nombre] = sum(e[0] * e[col] for e in errores.values()) / n_total
        if abs(mae[nombre] - oficial) > 1e-6:
            raise SystemExit(f'El MAE de {nombre} ({mae[nombre]:.6f}) no coincide con el del entrenamiento ({oficial:.6f}).')

    # Películas de prueba de cada usuario elegible, ordenadas por la nota estimada; las 10 primeras son su Top-10
    tops = {}
    for uid, filas in prueba.groupby('userId'):
        if len(filas) < MIN_PRUEBA:
            continue
        if any((uid, int(mid)) in entrenamiento for mid in filas['movieId']):
            raise SystemExit(f'El usuario {uid} tiene películas en entrenamiento y en prueba.')
        ii = np.array([pos_i[int(mid)] for mid in filas['movieId']])
        u = pos_u[int(uid)]
        estimada = np.clip(mu + bu[u] + bi[ii] + Q[ii] @ P[u], 0.5, 5.0)
        lista = filas.assign(estimada=estimada).iloc[np.argsort(-estimada)]
        gusto = lista['rating'].iloc[:TOP_K] >= RELEVANTE
        populares = np.argsort(-np.nan_to_num(filas['movieId'].map(popularidad).to_numpy(float)))[:TOP_K]
        tops[int(uid)] = {
            'n_prueba': len(lista), 'lista': lista,
            'aciertos': int(gusto.sum()), 'top': ''.join('1' if g else '0' for g in gusto),
            'populares': int((filas['rating'].to_numpy()[populares] >= RELEVANTE).sum()),
            'gustaron': int((lista['rating'] >= RELEVANTE).sum()),
        }

    p10 = float(np.mean([t['aciertos'] / TOP_K for t in tops.values()]))
    oficial = json.loads((RESULTADOS / 'antes_despues.json').read_text(encoding='utf-8'))
    if abs(p10 - oficial['p10_modelo']) > 1e-9 or len(tops) != oficial['n_usuarios']:
        raise SystemExit('La Precision@10 no coincide con antes_despues.json: algo cambió en el protocolo.')
    p10_popularidad = float(np.mean([t['populares'] / TOP_K for t in tops.values()]))
    if abs(p10_popularidad - oficial['p10_popularidad']) > 1e-9:
        raise SystemExit('La Precision@10 de la popularidad no coincide con antes_despues.json.')


    def evento(fila):
        pelicula = titulos.loc[fila.movieId]
        generos = pelicula['genres']
        return {
            'movie_id': int(fila.movieId), 'titulo': str(pelicula['title']),
            'estimada': round(float(fila.estimada), 4), 'real': float(fila.rating),
            'poster': f'/poster/{fila.movieId}' if str(fila.movieId) in posters else None,  # lo sirve app.py
            'generos': [] if generos == '(no genres listed)' else generos.split('|'),
        }

    def caso(u):
        t = tops[u]
        return {'usuario': u, 'n_prueba': t['n_prueba'], 'aciertos': t['aciertos'], 'gustaron': t['gustaron'],
                'eventos': [evento(f) for f in t['lista'].itertuples(index=False)]}

    def elegir(uids, objetivo):
        # el MAE más cercano al objetivo; desempate: más películas en prueba, después userId menor
        return min(uids, key=lambda u: (abs(errores[u][1] - objetivo), -errores[u][0], u))

    mediana = float(np.median([e[1] for e in errores.values()]))
    candidatos = list(tops)  # con 10 notas o más: el caso por caso empieza por su Top-10
    maes = [errores[u][1] for u in candidatos]
    casos = {'mejor': elegir(candidatos, min(maes)), 'tipico': elegir(candidatos, mediana), 'peor': elegir(candidatos, max(maes))}

    # [usuario, notas en prueba, MAE del modelo, de la media por película, de la media global]
    sorteo = np.random.default_rng(protocolo['seed']).permutation(sorted(errores)).tolist()
    usuarios = [[u, errores[u][0], *(round(x, 4) for x in errores[u][1:])] for u in sorteo]

    commit = subprocess.run(['git', '-C', str(RAIZ), 'rev-parse', '--short', 'HEAD'],
                            capture_output=True, text=True).stdout.strip()
    return {
        'commit': commit, 'dataset': 'MovieLens ml-latest-small', 'calificaciones': len(ratings),
        'sha256_ratings': huella, 'factores': protocolo['k'], 'semilla': protocolo['seed'],
        'prueba': len(prueba), 'rmse': protocolo['rmse'], 'mae': protocolo['mae'], 'k': TOP_K, 'relevante': RELEVANTE,
        'mae_pelicula': mae['pelicula'], 'mae_global': mae['global'], 'p10_global': p10,
        'usuarios': usuarios, 'mediana': round(mediana, 4),
        'casos': {tipo: caso(u) | {'mae': round(errores[u][1], 4)} for tipo, u in casos.items()},
    }


def incrustar(datos):
    html = PAGINA.read_text(encoding='utf-8')
    # una película o un usuario por línea: los cambios se leen bien en git
    bloque = json.dumps(datos, ensure_ascii=False, separators=(',', ':')).replace('{"movie_id"', '\n{"movie_id"').replace('],[', '],\n[').replace('</', '<\\/')
    nuevo, n = re.subn(r'(<script type="application/json" id="replay-data">).*?(</script>)',
                       lambda m: m.group(1) + '\n' + bloque + '\n' + m.group(2), html, count=1, flags=re.S)
    if n != 1:
        raise SystemExit('No se encontró el bloque replay-data en ensayo.html.')
    PAGINA.write_text(nuevo, encoding='utf-8')


if __name__ == '__main__':
    datos = generar()
    incrustar(datos)
    print(f"Notas futuras: RMSE {datos['rmse']:.4f} · MAE {datos['mae']:.4f} en {datos['prueba']:,} notas de prueba")
    print(f"MAE de la popularidad {datos['mae_pelicula']:.4f} · media global {datos['mae_global']:.4f} en "
          f"{len(datos['usuarios'])} usuarios (modelo de {datos['factores']} factores, commit {datos['commit']})")
    print(f"MAE mediano por usuario {datos['mediana']:.2f}")
    for tipo, c in datos['casos'].items():
        print(f"  {tipo}: usuario {c['usuario']} (MAE {c['mae']:.2f}, {c['n_prueba']} películas, Top-10 {c['aciertos']}/10)")
    print(f'-> {PAGINA.relative_to(RAIZ)}')
