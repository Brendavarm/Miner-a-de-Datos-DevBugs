# -*- coding: utf-8 -*-
"""Partición temporal por usuario, la misma para todo el proyecto.

Para predecir las FUTURAS calificaciones de cada persona, el modelo aprende con su
historial más antiguo y se evalúa con sus calificaciones más recientes:

    por usuario, ordenado por fecha:  [ ...... 80% más antiguo ...... | 20% más reciente ]
                                                entrenamiento                 prueba

Todos los usuarios de ml-latest-small tienen 20 notas o más, así que cada uno aporta
al menos 4 a la prueba y nadie queda sin historial para entrenar.
"""
import numpy as np
import pandas as pd

PRUEBA = 0.20       # parte más reciente de cada usuario que se reserva para evaluar
VALIDACION = 0.10   # parte más reciente del entrenamiento de cada usuario, para la parada temprana


def particion(df, fraccion=PRUEBA):
    """Índices de df (antiguos, recientes): por usuario, su `fraccion` de notas más recientes va a la segunda parte.

    Los empates de fecha se deshacen por movieId para que el corte sea siempre el mismo.
    """
    orden = df.sort_values(['userId', 'timestamp', 'movieId'], kind='stable')
    pos = orden.groupby('userId').cumcount().to_numpy()
    n = orden.groupby('userId')['userId'].transform('size').to_numpy()
    reciente = pos >= n - np.floor(n * fraccion).astype(int)
    return orden.index[~reciente].to_numpy(), orden.index[reciente].to_numpy()


if __name__ == '__main__':  # comprobación rápida: python modelo/scripts/particion.py
    from pathlib import Path
    df = pd.read_csv(Path(__file__).resolve().parents[2] / 'datos' / 'ml-latest-small' / 'ratings.csv')
    tr, te = particion(df)
    assert len(tr) + len(te) == len(df) and not set(tr) & set(te)
    a, b = df.loc[tr], df.loc[te]
    # ninguna nota de prueba es anterior a la última de entrenamiento del mismo usuario
    assert (b.groupby('userId').timestamp.min() >= a.groupby('userId').timestamp.max()).all()
    assert b.groupby('userId').size().min() >= 4 and set(a.userId) == set(df.userId)
    print(f'OK  entrenamiento {len(tr):,}  prueba {len(te):,}  usuarios {df.userId.nunique()}')
