"""Genera los datos del ensayo «Perfiles en directo» y los incrusta en web/static/ensayo.html.

Uso, desde la raíz del repositorio y con el modelo entrenado y el cuaderno K-Means ejecutado:
    python WRANGLER/04_modelado/scripts/00_entrenar_todo.py
    python web/generar_ensayo.py

Qué hace:
- Repite la partición de 03c_antes_despues.py (semilla del modelo, 80/20) y, para cada usuario
  con al menos 10 notas en prueba, ordena esas películas por la nota que predice el modelo
  y cuenta cuántas de las 10 primeras tenían 4 estrellas o más en la realidad. La página recibe la
  lista completa de los usuarios elegidos, no solo el Top-10.
- Comprueba que el promedio coincide con la Precision@10 de antes_despues.json.
- Para cada perfil de K-Means elige dos casos con una regla fija:
    típico: aciertos más cercanos a la mediana del perfil; si empatan, más películas en prueba
            y después el userId menor.
    peor:   menos aciertos del perfil; mismos desempates.
- Para la función completa guarda a todos los usuarios evaluados, en un orden sorteado con la
  semilla del modelo: sus aciertos con el modelo, con la popularidad y lo que daría el azar.
- Guarda el resultado dentro de ensayo.html (bloque <script id="replay-data">), así la página
  funciona servida por Flask y también abierta como archivo, sin conexión.

Basado en el generador del ensayo que preparó el equipo (DevBugs_generar_replay.py).
"""
import hashlib
import json
import re
import subprocess
from pathlib import Path

import numpy as np
import pandas as pd

RAIZ = Path(__file__).resolve().parent.parent
DATOS = RAIZ / 'anexo_ml-latest-small' / 'ml-latest-small'
RESULTADOS = RAIZ / 'WRANGLER' / '04_modelado' / 'resultados'
CLUSTERS = RAIZ / 'anexo_ml-latest-small' / 'output_kmeans' / 'usuarios_clusters.csv'
PAGINA = Path(__file__).parent / 'static' / 'ensayo.html'
PERFILES_JSON = Path(__file__).parent / 'static' / 'contagio-perfiles.json'  # para el mapa de estrenos
POSTERS = Path(__file__).parent / 'posters.json'

TOP_K = 10
RELEVANTE = 4.0
MIN_PRUEBA = 10  # mismo criterio de usuarios elegibles que 03c_antes_despues.py
VOTOS_POPULAR = 50  # popularidad de 03c_antes_despues.py: mejor promedio entre las de 50 votos o más
# Nombres del cuaderno h4_1_kmeans_movielens.ipynb (semilla 777) y tamaño con el que se documentaron
PERFILES = {
    0: ('Ocasionales inactivos', 286),
    1: ('Intensivos de larga trayectoria', 151),
    2: ('Ocasionales recientes con notas altas', 156),
    3: ('Etiquetadores', 17),
}


def generar():
    protocolo = json.loads((RESULTADOS / 'mf_numpy.json').read_text(encoding='utf-8'))
    huella = hashlib.sha256((DATOS / 'ratings.csv').read_bytes()).hexdigest()
    if protocolo.get('sha256_ratings') != huella:
        raise SystemExit('ratings.csv no es el mismo con el que se entrenó el modelo: vuelve a entrenar.')
    if not CLUSTERS.exists():
        raise SystemExit(f'Falta {CLUSTERS.relative_to(RAIZ)}: ejecuta el cuaderno h4_1_kmeans_movielens.ipynb.')

    ratings = pd.read_csv(DATOS / 'ratings.csv')
    titulos = pd.read_csv(DATOS / 'movies.csv').set_index('movieId')
    posters = json.loads(POSTERS.read_text(encoding='utf-8')) if POSTERS.exists() else {}
    grupo = pd.read_csv(CLUSTERS).set_index('userId')['Cluster']
    tamanos = grupo.value_counts().to_dict()
    if {k: n for k, (_, n) in PERFILES.items()} != tamanos:
        raise SystemExit(f'Los perfiles de K-Means cambiaron ({tamanos}): revisa los nombres de PERFILES.')

    # misma partición que 03b/03c
    orden = np.random.default_rng(protocolo['seed']).permutation(len(ratings))
    corte = protocolo['particion']['train']
    prueba = ratings.iloc[orden[corte:]]
    votos = ratings.iloc[orden[:corte]].groupby('movieId')['rating'].agg(['size', 'mean'])
    popularidad = votos['mean'].where(votos['size'] >= VOTOS_POPULAR)
    if len(prueba) != protocolo['particion']['test']:
        raise SystemExit('El tamaño de la prueba no coincide con el del entrenamiento.')
    entrenamiento = set(ratings.iloc[orden[:corte]][['userId', 'movieId']].itertuples(index=False, name=None))

    with np.load(RESULTADOS / 'modelo_mf.npz', allow_pickle=True) as m:
        P, Q, bu, bi, mu = m['P'], m['Q'], m['bu'], m['bi'], float(m['mu'])
        if P.shape[1] != protocolo['k']:
            raise SystemExit('El modelo guardado no coincide con mf_numpy.json: vuelve a entrenar.')
        pos_u = {int(u): i for i, u in enumerate(m['users'])}
        pos_i = {int(i): j for j, i in enumerate(m['items'])}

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

    # lo que daría ordenar sus películas al azar: la proporción de cada usuario con 4★ o más
    p10_azar = float(np.mean([t['gustaron'] / t['n_prueba'] for t in tops.values()]))

    def evento(fila):
        pelicula = titulos.loc[fila.movieId]
        generos = pelicula['genres']
        return {
            'movie_id': int(fila.movieId), 'titulo': str(pelicula['title']),
            'estimada': round(float(fila.estimada), 4), 'real': float(fila.rating),
            'poster': posters.get(str(fila.movieId)),
            'generos': [] if generos == '(no genres listed)' else generos.split('|'),
        }

    def caso(u):
        t = tops[u]
        return {'usuario': u, 'n_prueba': t['n_prueba'], 'aciertos': t['aciertos'], 'gustaron': t['gustaron'],
                'eventos': [evento(f) for f in t['lista'].itertuples(index=False)]}

    def elegir(uids, objetivo):
        # el más cercano al objetivo; desempate: más películas en prueba, después userId menor
        return min(uids, key=lambda u: (abs(tops[u]['aciertos'] - objetivo), -tops[u]['n_prueba'], u))

    perfiles = []
    for cl, (nombre, tamano) in PERFILES.items():
        uids = [u for u in tops if grupo.get(u) == cl]
        aciertos = np.array([tops[u]['aciertos'] for u in uids])
        mediana = float(np.median(aciertos))
        casos = {'tipico': elegir(uids, mediana), 'peor': elegir(uids, aciertos.min())}
        perfiles.append({
            'cluster': cl, 'nombre': nombre, 'tamano': tamano, 'evaluables': len(uids),
            'mediana': mediana, 'media': round(float(aciertos.mean()), 2),
            'casos': {tipo: caso(u) for tipo, u in casos.items()},
        })

    # [usuario, perfil, Top-10 (1 = 4★ o más), aciertos de la popularidad, notas en prueba, cuántas le gustaron]
    sorteo = np.random.default_rng(protocolo['seed']).permutation(sorted(tops)).tolist()
    usuarios = [[u, int(grupo[u]), tops[u]['top'], tops[u]['populares'], tops[u]['n_prueba'], tops[u]['gustaron']]
                for u in sorteo]

    commit = subprocess.run(['git', '-C', str(RAIZ), 'rev-parse', '--short', 'HEAD'],
                            capture_output=True, text=True).stdout.strip()
    return {
        'commit': commit, 'dataset': 'MovieLens ml-latest-small', 'calificaciones': len(ratings),
        'sha256_ratings': huella, 'factores': protocolo['k'], 'semilla': protocolo['seed'],
        'prueba': len(prueba), 'k': TOP_K, 'relevante': RELEVANTE,
        'p10_global': p10, 'p10_popularidad': p10_popularidad, 'p10_azar': p10_azar,
        'usuarios_evaluados': len(tops), 'usuarios': usuarios, 'perfiles': perfiles,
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
    grupo = pd.read_csv(CLUSTERS).sort_values('userId')['Cluster']
    PERFILES_JSON.write_text(json.dumps({'nombres': [n for n, _ in PERFILES.values()], 'perfil': grupo.tolist()},
                                        ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print(f"Precision@10 global {datos['p10_global']:.2%} (al azar {datos['p10_azar']:.2%}) en {datos['usuarios_evaluados']} usuarios "
          f"(modelo de {datos['factores']} factores, commit {datos['commit']})")
    for p in datos['perfiles']:
        t, w = p['casos']['tipico'], p['casos']['peor']
        print(f"  {p['cluster']} {p['nombre']}: mediana {p['mediana']:g}/10 · típico usuario {t['usuario']} "
              f"({t['aciertos']}/10, {t['n_prueba']} películas) · peor usuario {w['usuario']} "
              f"({w['aciertos']}/10, {w['n_prueba']} películas)")
    print(f'-> {PAGINA.relative_to(RAIZ)}')
