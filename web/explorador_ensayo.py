"""Cobertura de MovieLens y notas de prueba para todos sus usuarios."""

import sys
import unicodedata
from pathlib import Path

import numpy as np
from flask import jsonify, request

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'modelo' / 'scripts'))
from particion import particion as particion_temporal  # noqa: E402  la misma del entrenamiento


def normalizar(texto):
    return ''.join(c for c in unicodedata.normalize('NFKD', texto.casefold())
                   if not unicodedata.combining(c))


def registrar_explorador(app, peliculas, ratings, protocolo, predecir, minimo, k, posters):
    particion = protocolo['particion']
    _, i_prueba = particion_temporal(ratings)
    prueba = ratings.loc[i_prueba]
    corte = len(ratings) - len(prueba)
    por_usuario = ratings.groupby('userId').size().to_dict()
    pruebas_usuario = dict(tuple(prueba.groupby('userId')))
    por_pelicula = ratings.groupby('movieId')['userId'].nunique()
    prueba_pelicula = prueba.groupby('movieId').size()
    catalogo = peliculas[['titulo', 'year', 'n', 'lista_generos']].copy()
    catalogo['usuarios'] = por_pelicula.reindex(catalogo.index, fill_value=0)
    catalogo['prueba'] = prueba_pelicula.reindex(catalogo.index, fill_value=0)
    catalogo['busqueda'] = catalogo['titulo'].map(normalizar)
    catalogo = catalogo.sort_values(['usuarios', 'busqueda'], ascending=[False, True])
    filtros = {
        'todas': catalogo,
        'candidatas': catalogo[catalogo['n'] >= minimo],
        'prueba': catalogo[catalogo['prueba'] > 0],
        'sin-notas': catalogo[catalogo['n'] == 0],
        'una-nota': catalogo[catalogo['n'] == 1],
    }
    posibles = len(por_usuario) * len(catalogo)
    observadas = int(por_pelicula.sum())
    resumen = {
        'peliculas': len(catalogo), 'calificadas': int((catalogo['n'] > 0).sum()),
        'candidatas': len(filtros['candidatas']), 'peliculas_prueba': len(filtros['prueba']),
        'sin_notas': len(filtros['sin-notas']), 'una_nota': len(filtros['una-nota']),
        'usuarios': len(por_usuario), 'evaluables': sum(len(f) >= k for f in pruebas_usuario.values()),
        'calificaciones': len(ratings), 'posibles': posibles, 'sin_registro': posibles - observadas,
        'densidad': observadas / posibles, 'entrenamiento': corte, 'prueba': len(prueba),
        'validacion': particion['validacion'], 'minimo': minimo, 'k': k,
        'semilla': protocolo['seed'],
    }

    @app.get('/api/ensayo/resumen')
    def resumen_ensayo():
        return jsonify(resumen)

    @app.get('/api/ensayo/peliculas')
    def catalogo_ensayo():
        elegidas = filtros.get(request.args.get('filtro', 'todas'))
        if elegidas is None:
            return jsonify(error='Filtro de películas desconocido.'), 400
        consulta = normalizar(request.args.get('q', '').strip())
        if consulta:
            coincide = elegidas['busqueda'].str.contains(consulta, regex=False)
            if len(consulta) == 4 and consulta.isascii() and consulta.isdigit():
                coincide |= elegidas['year'].eq(int(consulta))
            elegidas = elegidas[coincide]
        total = len(elegidas)
        por_pagina = 20
        paginas = max(1, (total + por_pagina - 1) // por_pagina)
        pagina = min(paginas, max(1, request.args.get('pagina', 1, type=int)))
        inicio = (pagina - 1) * por_pagina
        filas = []
        for mid, fila in elegidas.iloc[inicio:inicio + por_pagina].iterrows():
            filas.append({
                'id': int(mid), 'titulo': fila.titulo,
                'anio': None if np.isnan(fila.year) else int(fila.year), 'generos': fila.lista_generos,
                'usuarios': int(fila.usuarios), 'notas': int(fila.n), 'prueba': int(fila.prueba),
                'candidata': bool(fila.n >= minimo),
            })
        return jsonify(filas=filas, total=total, pagina=pagina, paginas=paginas)

    @app.get('/api/ensayo/usuarios/<int:uid>')
    def usuario_ensayo(uid):
        total = por_usuario.get(uid)
        if total is None:
            return jsonify(error='Ese usuario no figura en MovieLens.'), 404
        filas = pruebas_usuario.get(uid)
        resultados = []
        if filas is not None:
            mids = filas['movieId'].to_numpy()
            estimadas = predecir(uid, mids)
            reales = filas['rating'].to_numpy()
            orden = np.argsort(-estimadas)
            for puesto, i in enumerate(orden, start=1):
                pelicula = catalogo.loc[mids[i]]
                resultados.append({
                    'puesto': puesto, 'id': int(mids[i]), 'titulo': pelicula.titulo,
                    'anio': None if np.isnan(pelicula.year) else int(pelicula.year),
                    'generos': pelicula.lista_generos, 'poster': posters.get(int(mids[i])),
                    'usuarios': int(pelicula.usuarios), 'real': float(reales[i]),
                    'estimada': round(float(estimadas[i]), 4),
                })
        evaluable = len(resultados) >= k
        return jsonify(usuario=uid, total=total, entrenamiento=total - len(resultados),
                       prueba=len(resultados), evaluable=evaluable, k=k,
                       aciertos_top=sum(f['real'] >= 4 for f in resultados[:k]) if evaluable else None,
                       filas=resultados)
