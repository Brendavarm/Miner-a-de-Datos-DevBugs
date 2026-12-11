"""Genera los datos de «Perfiles en directo» y los incrusta en web/static/ensayo.html.

Uso, desde la raíz del repositorio:  python web/generar_ensayo.py

Qué hace:
- Entrena el árbol de decisión del proyecto (web/arbol.py, el mismo del cuaderno 08) y toma sus
  20.164 calificaciones de prueba: para cada una, lo que respondió el árbol y la nota real.
- Comprueba que la exactitud sumada persona por persona es la del informe (70,8 %).
- Agrupa a las personas por su tasa de «Me gusta», con los cortes del propio árbol, y en cada grupo
  elige dos casos con una regla fija, entre quienes tienen al menos 10 calificaciones de prueba:
    típico: exactitud más cercana a la mediana del grupo; si empatan, más calificaciones de prueba
            y después el userId menor.
    peor:   la exactitud más baja del grupo; mismos desempates.
- Para la función completa guarda a todas las personas con calificaciones de prueba, en un orden
  sorteado con la semilla del árbol: aciertos del árbol, de la regresión logística y cuántas le gustaron.
- Guarda el resultado dentro de ensayo.html (bloque <script id="replay-data">), así la página funciona
  servida por Flask y también abierta como archivo (sin pósters).
"""
import json
import re
import subprocess
from pathlib import Path

import numpy as np

from arbol import ESTRELLAS_ME_GUSTA, GRUPOS, RANDOM_STATE, UMBRAL, Arbol
from posters import url_local

RAIZ = Path(__file__).resolve().parent.parent
DATOS = RAIZ / 'anexo_ml-latest-small' / 'ml-latest-small'
PAGINA = Path(__file__).parent / 'static' / 'ensayo.html'
MIN_PRUEBA = 10  # para elegir los casos: con menos calificaciones la exactitud de una persona es muy gruesa


def generar(arbol=None):
    arbol = arbol or Arbol(DATOS)
    pr = arbol.prueba
    acierta = (pr['prob'] > UMBRAL) == (pr['rating'] >= ESTRELLAS_ME_GUSTA)
    acierta_logit = (pr['prob_logit'] > UMBRAL) == (pr['rating'] >= ESTRELLAS_ME_GUSTA)
    por_usuario = pr.assign(a=acierta, l=acierta_logit, g=pr['rating'] >= ESTRELLAS_ME_GUSTA).groupby('userId').agg(
        n=('a', 'size'), aciertos=('a', 'sum'), logit=('l', 'sum'), gustaron=('g', 'sum'))
    exactitud = por_usuario['aciertos'].sum() / por_usuario['n'].sum()
    if abs(exactitud - arbol.publico['test']['exactitud']) > 1e-6:  # publico va redondeado a 6 decimales
        raise SystemExit('La exactitud por persona no suma la del árbol: algo cambió en el protocolo.')

    todos = {u: arbol.grupo(arbol.tasa_usuario(u)) for u in arbol._tasa_usuario.index}
    grupos = []
    for g, (nombre, rango) in enumerate(zip(GRUPOS, arbol.rangos())):
        elegibles = por_usuario[(por_usuario['n'] >= MIN_PRUEBA) & (por_usuario.index.map(todos) == g)]
        exactitudes = elegibles['aciertos'] / elegibles['n']
        mediana = float(exactitudes.median())

        def elegir(objetivo):
            return min(elegibles.index, key=lambda u: (abs(exactitudes[u] - objetivo), -elegibles.at[u, 'n'], u))
        del_grupo = por_usuario[por_usuario.index.map(todos) == g]
        grupos.append({
            'grupo': g, 'nombre': nombre, 'rango': rango, 'tamano': sum(v == g for v in todos.values()),
            'evaluables': len(del_grupo), 'mediana': round(mediana, 4),
            'exactitud': round(float(del_grupo['aciertos'].sum() / del_grupo['n'].sum()), 4),
            'casos': {'tipico': arbol.caso(elegir(mediana), url_local), 'peor': arbol.caso(elegir(exactitudes.min()), url_local)},
        })

    # [usuario, grupo, calificaciones de prueba, aciertos del árbol, aciertos de la regresión logística,
    #  cuántas le gustaron, aciertos de sus 10 primeras en el orden del árbol]
    sorteo = np.random.default_rng(RANDOM_STATE).permutation(sorted(por_usuario.index)).tolist()
    primeras = {u: arbol.caso(u)['primeras'] for u in sorteo}
    usuarios = [[u, todos[u], *(int(por_usuario.at[u, c]) for c in ('n', 'aciertos', 'logit', 'gustaron')), primeras[u]]
                for u in sorteo]

    commit = subprocess.run(['git', '-C', str(RAIZ), 'rev-parse', '--short', 'HEAD'], capture_output=True, text=True).stdout.strip()
    a = arbol.publico
    return {
        'commit': commit, 'dataset': 'MovieLens ml-latest-small', 'semilla': RANDOM_STATE, 'umbral': UMBRAL,
        'relevante': float(ESTRELLAS_ME_GUSTA), 'k': 10, 'prueba': a['n_test'], 'profundidad': a['profundidad'],
        'hojas': a['hojas'], 'exactitud': a['test']['exactitud'], 'logit': a['logit']['exactitud'], 'base': a['base'],
        'usuarios_evaluados': len(usuarios), 'personas': len(todos), 'usuarios': usuarios, 'grupos': grupos,
    }


def incrustar(datos):
    html = PAGINA.read_text(encoding='utf-8')
    # una película o una persona por línea: los cambios se leen bien en git
    bloque = json.dumps(datos, ensure_ascii=False, separators=(',', ':')).replace('{"movie_id"', '\n{"movie_id"').replace('],[', '],\n[').replace('</', '<\\/')
    nuevo, n = re.subn(r'(<script type="application/json" id="replay-data">).*?(</script>)',
                       lambda m: m.group(1) + '\n' + bloque + '\n' + m.group(2), html, count=1, flags=re.S)
    if n != 1:
        raise SystemExit('No se encontró el bloque replay-data en ensayo.html.')
    PAGINA.write_text(nuevo, encoding='utf-8')


if __name__ == '__main__':
    datos = generar()
    incrustar(datos)
    print(f"Exactitud del árbol {datos['exactitud']:.2%} (regresión logística {datos['logit']:.2%}, línea base {datos['base']:.2%}) "
          f"en {datos['prueba']} calificaciones de {datos['usuarios_evaluados']} personas (commit {datos['commit']})")
    for g in datos['grupos']:
        t, w = g['casos']['tipico'], g['casos']['peor']
        print(f"  {g['nombre']} (tasa {g['rango']}, {g['tamano']} personas): exactitud {g['exactitud']:.1%}, mediana {g['mediana']:.1%} · "
              f"típico {t['usuario']} ({t['aciertos']}/{t['n_prueba']}) · peor {w['usuario']} ({w['aciertos']}/{w['n_prueba']})")
    print(f'-> {PAGINA.relative_to(RAIZ)}')
