"""Datos del simulador de estrenos (/simulador): qué nota le pondría cada usuario a una película.

La simulación corre en el navegador (static/contagio-modelo.js). Aquí solo se entregan los datos:
la nota real si el usuario calificó la película y, si no, la que estima el modelo del proyecto.
"""
from flask import jsonify


def registrar_contagio(app, ratings, estimar_todos, ficha, u_idx):
    usuarios = sorted(u_idx)
    por_usuario = ratings.groupby('userId').size()
    actividad = [int(por_usuario[u]) for u in usuarios]
    reales = {mid: dict(zip(g['userId'], g['rating'])) for mid, g in ratings.groupby('movieId')}

    @app.get('/api/simulador/<int:mid>')
    def contagio(mid):
        if mid not in reales:
            return jsonify(error='Esa película no tiene calificaciones en MovieLens.'), 404
        estimadas = estimar_todos(mid)
        notas = [float(reales[mid][u]) if u in reales[mid] else round(float(estimadas[u_idx[u]]), 4)
                 for u in usuarios]
        p = ficha(mid)
        return jsonify(id=mid, titulo=p['titulo'], anio=p.get('anio'), poster=p['poster'],
                       reales=len(reales[mid]), notas=notas, actividad=actividad)
