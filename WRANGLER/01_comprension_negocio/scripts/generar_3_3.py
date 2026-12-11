# -*- coding: utf-8 -*-
"""
Genera el material de apoyo del punto 3.3:
la VARIABLE OBJETIVO le_gusta, construida con la columna 'rating'.

Salidas:
  WRANGLER/01_comprension_negocio/graficos/3_3_variable_objetivo.png

Uso:  python WRANGLER/01_comprension_negocio/scripts/generar_3_3.py
"""
import pandas as pd, numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle
from pathlib import Path

def miles(n):
    """Separador de miles español."""
    return f"{n:,}".replace(",", ".")

RAIZ = Path(__file__).resolve().parents[3]
DATOS = RAIZ / "anexo_ml-latest-small/ml-latest-small"
RATINGS = DATOS / "ratings.csv"
SALIDA = RAIZ / "WRANGLER/01_comprension_negocio/graficos/3_3_variable_objetivo.png"

print("Cargando", RATINGS, "...")
df = pd.read_csv(RATINGS).merge(pd.read_csv(DATOS / "movies.csv"), on="movieId", how="left")
print(f"  {len(df):,} filas, columnas: {list(df.columns)}")

# ---------------------------------------------------------------- CIFRAS
n_users = df.userId.nunique()
n_items = df.movieId.nunique()
total   = n_users * n_items
obs     = len(df)
vacias  = total - obs
dist    = df.rating.value_counts().sort_index()
gusta   = (df.rating >= 4).mean()
df["le_gusta"] = (df.rating >= 4).astype(int)

# ---------------------------------------------------------------- FIGURA
fig = plt.figure(figsize=(16, 9.5))
fig.patch.set_facecolor("white")
gs = fig.add_gridspec(2, 2, height_ratios=[1, 1.05],
                      hspace=0.32, wspace=0.22,
                      left=0.05, right=0.96, top=0.88, bottom=0.06)

fig.suptitle("3.3  LA VARIABLE OBJETIVO:  le_gusta",
             fontsize=20, fontweight="bold", y=0.965)
fig.text(0.5, 0.918,
         f"MovieLens ml-latest-small  ·  {miles(obs)} calificaciones  ·  {miles(n_users)} usuarios  ·  {miles(n_items)} peliculas calificadas",
         ha="center", fontsize=11, color="#555555")

AZUL, ROJO, GRIS = "#1f77b4", "#d62728", "#888888"

# --- (A) forma larga: la tabla ---------------------------------------
ax = fig.add_subplot(gs[0, 0]); ax.axis("off")
ax.set_title("A)  De donde sale:  columna 'rating' de ratings.csv",
             fontsize=12, fontweight="bold", loc="left", pad=14)

filas = df[["userId", "movieId", "title", "rating", "le_gusta"]].head(6).values
cab = ["userId", "movieId", "title", "rating", "le_gusta"]
tabla = ax.table(
    cellText=[[f"{int(a)}", f"{int(b)}", (c[:24] + "…") if len(c) > 24 else c, f"{d:g}", f"{int(e)}"]
              for a, b, c, d, e in filas],
    colLabels=cab, cellLoc="center", loc="upper center",
    colWidths=[0.12, 0.13, 0.45, 0.13, 0.15])
tabla.auto_set_font_size(False); tabla.set_fontsize(10.5); tabla.scale(1, 1.85)
for (r, c), cell in tabla.get_celld().items():
    cell.set_edgecolor("#cccccc")
    if r == 0:
        cell.set_facecolor("#e8e8e8"); cell.set_text_props(fontweight="bold")
    if c == 4:                                   # resaltar la variable objetivo
        cell.set_facecolor("#ffd9d9" if r > 0 else "#f2a0a0")
        cell.set_text_props(fontweight="bold", color="#8b0000" if r > 0 else "black")
    if c == 2:
        cell.set_text_props(ha="left")
ax.text(0.5, 0.14,
        f"le_gusta = 1 si rating >= 4.   Ejemplo:  rating {filas[0][3]:g}  ->  le_gusta = {int(filas[0][4])}",
        ha="center", fontsize=11, style="italic", color="#333333",
        transform=ax.transAxes)
ax.text(0.5, 0.04, f"{miles(obs)} filas como estas  ({obs/total*100:.2f}% de la matriz)",
        ha="center", fontsize=10, color=GRIS, transform=ax.transAxes)

# --- (B) forma matriz: los huecos ------------------------------------
ax = fig.add_subplot(gs[0, 1]); ax.axis("off")
ax.set_title("B)  Que hay que predecir:  celdas vacias (esquema)",
             fontsize=13, fontweight="bold", loc="left", pad=14)

rng = np.random.default_rng(7)
nf, nc = 6, 8
ax.set_xlim(-1.55, nc + 0.4); ax.set_ylim(-1.5, nf + 1.75); ax.invert_yaxis()
for i in range(nf):
    for j in range(nc):
        hay = (i == 0 and j == 0) or rng.random() < 0.017
        val = f"{rng.integers(0, 2)}" if hay else "?"
        ax.add_patch(Rectangle((j, i), .92, .88,
                               facecolor="#cfe3f3" if hay else "#fdecec",
                               edgecolor="#b0b0b0", lw=.8))
        ax.text(j + .46, i + .44, val, ha="center", va="center",
                fontsize=13 if hay else 15,
                fontweight="bold", color=AZUL if hay else ROJO)
    ax.text(-.25, i + .44, f"u{i+1}", ha="right", va="center", fontsize=10)
for j in range(nc):
    ax.text(j + .46, -.22, f"i{j+1}", ha="center", va="bottom", fontsize=10)
ax.text(-1.35, nf/2, f"usuarios\n{miles(n_users)}", rotation=90, ha="center", va="center",
        fontsize=11, fontweight="bold")
ax.text(nc/2, -1.05, f"peliculas   {miles(n_items)}", ha="center", fontsize=11, fontweight="bold")

ax.add_patch(Rectangle((0, nf + .35), .8, .55, facecolor="#cfe3f3", edgecolor="#b0b0b0"))
ax.text(1.0, nf + .63, f"observadas: {miles(obs)}  ({obs/total*100:.2f}%)  → datos disponibles",
        va="center", fontsize=10.5)
ax.add_patch(Rectangle((0, nf + 1.0), .8, .55, facecolor="#fdecec", edgecolor="#b0b0b0"))
ax.text(1.0, nf + 1.28, f"vacias: {miles(vacias)}  ({vacias/total*100:.2f}%)  → ¿le gustara?",
        va="center", fontsize=10.5, fontweight="bold", color=ROJO)

# --- (C) distribucion de la variable ---------------------------------
ax = fig.add_subplot(gs[1, 0])
ax.set_title("C)  Las estrellas se dividen en dos clases",
             fontsize=13, fontweight="bold", loc="left", pad=12)
barras = ax.bar([f"{k:g}★" for k in dist.index], dist.values,
                color=[AZUL if k >= 4 else ROJO for k in dist.index],
                edgecolor="white", lw=1.5)
for b, v in zip(barras, dist.values):
    ax.text(b.get_x() + b.get_width()/2, v + dist.max() * .02,
            f"{v/obs*100:.1f}%", ha="center", fontsize=8, fontweight="bold")
ax.axhline(0, color="#333333", lw=1)
ax.set_ylabel("nº de calificaciones", fontsize=11)
ax.set_ylim(0, dist.max() * 1.55)
ax.spines[["top", "right"]].set_visible(False)
ax.text(.99, .93, f"Me gusta (le_gusta = 1): {gusta*100:.1f}%\nNo me gusta (le_gusta = 0): {(1-gusta)*100:.1f}%".replace(".", ","),
        transform=ax.transAxes, ha="right", va="top", fontsize=11,
        bbox=dict(boxstyle="round,pad=0.5", fc="#f4f4f4", ec="#bbbbbb"))
ax.text(.02, .93, "Rojo: 0,5 a 3,5★ (No me gusta)\nAzul: 4 a 5★ (Me gusta)",
        transform=ax.transAxes, ha="left", va="top", fontsize=10.5,
        style="italic", color="#8b0000",
        bbox=dict(boxstyle="round,pad=0.45", fc="#fdecec", ec="#e0a0a0"))

# --- (D) ficha resumen ------------------------------------------------
ax = fig.add_subplot(gs[1, 1]); ax.axis("off")
ax.set_title("D)  Ficha de la variable", fontsize=13, fontweight="bold",
             loc="left", pad=12)
ax.add_patch(Rectangle((0, 0), 1, .93, transform=ax.transAxes,
                       facecolor="#fafafa", edgecolor="#cccccc", lw=1.2))
ficha = [
    ("Nombre",              "le_gusta"),
    ("Se lee",              "¿al usuario le gusto la pelicula?"),
    ("Tipo",                "binaria  ·  clasificacion supervisada"),
    ("Valores",             "1 = Me gusta (4; 4,5 o 5★)  ·  0 = No me gusta"),
    ("Se construye con",    "ratings.csv, columna 'rating' >= 4"),
    ("Valores conocidos",   miles(obs)),
    ("Valores a predecir",  miles(vacias)),
    ("Modelo",              "arbol de decision (comparado con regresion logistica)"),
    ("Metrica principal",   "exactitud, con AUC"),
    ("Linea base",          f"{(1-gusta)*100:.1f}%  (responder siempre No me gusta)".replace(".", ",")),
    ("Resultado en prueba", "exactitud 70,8%  ·  AUC 0,781"),
]
y = .855
for k, v in ficha:
    destaca = k in ("Metrica principal", "Linea base", "Resultado en prueba")
    ax.text(.035, y, k, fontsize=10.5, fontweight="bold",
            color="#8b0000" if destaca else "#333333", transform=ax.transAxes)
    ax.text(.40, y, v, fontsize=10.5,
            fontweight="bold" if destaca else "normal",
            color="#8b0000" if destaca else "#000000", transform=ax.transAxes)
    y -= .0785

fig.savefig(SALIDA, dpi=150, facecolor="white")
print("  ->", SALIDA)
print("Listo.")
