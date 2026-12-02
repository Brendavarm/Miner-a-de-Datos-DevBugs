"""Gráfico simple: "Quienes califican más películas exploran más géneros".

Dataset: MovieLens ml-latest-small (100.836 calificaciones, 610 usuarios, 19 géneros).
Reemplaza el mapa de calor 8x8 por una sola idea: a más actividad, más géneros.

Uso (desde la raíz del repo):
    python WRANGLER/06_presentacion/grafico_actividad_vs_generos.py
"""
from pathlib import Path

import matplotlib.pyplot as plt
import pandas as pd

RAIZ = Path(__file__).resolve().parents[2]
DATA = RAIZ / 'anexo_ml-latest-small' / 'ml-latest-small'
SALIDA = Path(__file__).with_name('grafico_actividad_vs_generos.png')

# ── Datos por usuario (misma lógica que h4_1_kmeans_movielens.ipynb) ──
ratings = pd.read_csv(DATA / 'ratings.csv')
movies = pd.read_csv(DATA / 'movies.csv')
r = ratings.merge(movies[['movieId', 'genres']], on='movieId')
generos = r.assign(genre=r['genres'].str.split('|')).explode('genre')
generos = generos[generos['genre'] != '(no genres listed)']

users = pd.DataFrame({
    'NumRatings': ratings.groupby('userId').size(),
    'GenreDiversity': generos.groupby('userId')['genre'].nunique(),
})
rho = users.rank().corr().iloc[0, 1]          # Spearman = Pearson sobre rangos (sin scipy)
total_generos = generos['genre'].nunique()

# 4 grupos de igual tamaño según cuántas películas calificó cada usuario
users['Grupo'] = pd.qcut(users['NumRatings'], 4)
resumen = users.groupby('Grupo', observed=True).agg(
    minimo=('NumRatings', 'min'), maximo=('NumRatings', 'max'),
    generos=('GenreDiversity', 'median'), usuarios=('NumRatings', 'size'))
etiquetas = [f'{a}–{b}\ncalificaciones' for a, b in zip(resumen['minimo'], resumen['maximo'])]

print(f'Usuarios: {len(users)} | Calificaciones: {len(ratings):,} | Spearman: {rho:.2f}')
print(resumen)

# ── Gráfico con los colores de la presentación (Canva) ──
FONDO, TEXTO, SUAVE, ACENTO = '#1f3152', '#ffffff', '#b8c4d6', '#2bb3a3'
plt.rcParams['font.family'] = 'DejaVu Sans'
fig, ax = plt.subplots(figsize=(8, 5), dpi=200)
fig.patch.set_facecolor(FONDO)
ax.set_facecolor(FONDO)

colores = ['#5d7392', '#5d7392', '#5d7392', ACENTO]       # destaca el grupo más activo
barras = ax.bar(etiquetas, resumen['generos'], color=colores, width=0.62)
for barra, valor in zip(barras, resumen['generos']):
    ax.text(barra.get_x() + barra.get_width() / 2, valor + 0.3, f'{valor:.0f}',
            ha='center', va='bottom', color=TEXTO, fontsize=20, fontweight='bold')

ax.axhline(total_generos, color=SUAVE, linestyle='--', linewidth=1)
ax.text(-0.45, total_generos + 0.25, f'Máximo posible: {total_generos} géneros', ha='left',
        va='bottom', color=SUAVE, fontsize=10)

ax.set_ylim(0, total_generos + 3)
ax.set_ylabel('Géneros distintos que calificó\n(usuario típico, mediana)', color=SUAVE, fontsize=11)
ax.set_xlabel('Usuarios agrupados por actividad (≈150 usuarios por grupo)', color=SUAVE,
              fontsize=11, labelpad=10)
ax.tick_params(colors=SUAVE, labelsize=10, length=0)
ax.set_yticks([])
for lado in ['top', 'right', 'left']:
    ax.spines[lado].set_visible(False)
ax.spines['bottom'].set_color(SUAVE)

fig.tight_layout()
fig.savefig(SALIDA, facecolor=FONDO)
print('Guardado:', SALIDA)
