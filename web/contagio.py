"""Datos del mapa de estrenos (/simulador): a qué usuarios les gusta una película.

La simulación corre en el navegador (static/contagio-modelo.js). Aquí solo se entregan los datos, uno por bot:
si el usuario calificó la película, su nota real decide (4★ o más = le gusta); si no, decide el árbol de
decisión del proyecto, que predice «Me gusta» cuando la probabilidad supera 0,5.
"""
from flask import jsonify


def registrar_contagio(app, ratings, arbol, ficha, u_idx):
    usuarios = sorted(u_idx)
    por_usuario = ratings.groupby('userId').size()
    actividad = [int(por_usuario[u]) for u in usuarios]
    grupo = [arbol.grupo(arbol.tasa_usuario(u)) for u in usuarios]
    reales = {mid: dict(zip(g['userId'], g['rating'])) for mid, g in ratings.groupby('movieId')}

    @app.get('/api/simulador/<int:mid>')
    def contagio(mid):
        if mid not in reales:
            return jsonify(error='Esa película no tiene calificaciones en MovieLens.'), 404
        prob = arbol.para_todos(mid, usuarios)
        if prob is None:
            return jsonify(error='El árbol no puede responder: la película no tiene año de estreno.'), 404
        real = reales[mid]
        # 1 = le gusta, 0 = no; la probabilidad del árbol se envía también para los que sí la calificaron
        gusta = [int(real[u] >= 4) if u in real else int(p > arbol.UMBRAL) for u, p in zip(usuarios, prob)]
        p = ficha(mid)
        return jsonify(id=mid, titulo=p['titulo'], anio=p.get('anio'), poster=p['poster'],
                       reales=len(real), gusta=gusta, prob=[round(float(v), 3) for v in prob],
                       arbol_gusta=sum(int(v > arbol.UMBRAL) for u, v in zip(usuarios, prob) if u not in real),
                       actividad=actividad, grupo=grupo,
                       grupos=[f'{n} (tasa {r})' for n, r in zip(arbol.GRUPOS, arbol.rangos())])
