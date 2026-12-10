# Minería de Datos — DevBugs

Sistema de recomendación de películas con **MovieLens ml-latest-small (100K)** y metodología CRISP-DM.

Ingeniería de Sistemas — Universidad Franz Tamayo · Docente: Enrique Alejandro Laurel Cossio

## Datos y entregas

La fuente del proyecto es [MovieLens ml-latest-small](anexo_ml-latest-small/ml-latest-small/), con **100.836 calificaciones** de 610 usuarios. La carpeta contiene las calificaciones, el catálogo de películas, las etiquetas y los enlaces.

> **No es el «MovieLens 100K» clásico (`ml-100k`, 943 usuarios, 1998).** Este proyecto usa `ml-latest-small`: 100.836 calificaciones de 610 usuarios sobre 9.742 películas (9.724 con alguna nota), con etiquetas y sin datos demográficos (no trae sexo, edad ni ocupación). En la exposición conviene decir «MovieLens ml-latest-small, unas 100 mil calificaciones». Hasta el commit `856ab7ad` se usaba MovieLens 1M.

| Actividad | Archivo |
|---|---|
| Análisis exploratorio del Hito 2 | [Cuaderno de EDA](anexo_ml-latest-small/evaluacion_procesual_hito_2.ipynb) |
| Evaluación grupal CRISP-DM (H3) | [Cuaderno grupal](h3_03_evaluacion1_grupal_proyecto_crisp.ipynb) |
| Respuestas a las 10 preguntas | [Cuaderno de respuestas](eval_respuestas_10_preguntas.ipynb) |
| Clasificación con regresión logística | [Cuaderno de regresión](WRANGLER/07_regresion_logistica/regresion_logistica.ipynb) |
| Clasificación con árbol de decisión | [Cuaderno del árbol](WRANGLER/08_arbol_decision/arbol_decision.ipynb) · [Versión del anexo](anexo_ml-latest-small/arbol_decision_movielens.ipynb) (diagnóstico: tiene fuga de datos) |
| Segmentación con K-means | [Cuaderno del Hito 4](anexo_ml-latest-small/h4_1_kmeans_movielens.ipynb) |
| Recomendador y evaluación | [Entrenamiento](WRANGLER/04_modelado/scripts/00_entrenar_todo.py) · [Panel](WRANGLER/04_modelado/resultados.html) |
| Presentación | [Canva](enlace_canva.txt) |

## Cómo ejecutar

En PowerShell, desde la raíz del repositorio:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe WRANGLER/04_modelado/scripts/00_entrenar_todo.py
```

El entrenamiento genera el modelo y las métricas en `WRANGLER/04_modelado/resultados/`. Para ver el panel, inicia `python -m http.server` en la raíz y abre `http://localhost:8000/WRANGLER/04_modelado/resultados.html`. Para los cuadernos, abre la carpeta del repositorio en VS Code y elige el kernel de `.venv`; cada cuaderno usa rutas relativas a su propia carpeta.

### Web: Cartelera MovieLens

`web/` es una web en Flask. Su parte pública muestra las cifras del dataset ml-latest-small y las métricas del recomendador. Después de iniciar sesión, recomienda 10 películas a la persona del dataset que elijas, con el modelo de factorización matricial de `WRANGLER/04_modelado`. Si el modelo falta o es más viejo que los scripts de entrenamiento o los datos (por ejemplo, después de un `git pull`), la web lo vuelve a entrenar al arrancar.

La web y la evaluación usan listas de 10, pero no eligen entre las mismas películas. La web elige entre las que la persona **todavía no calificó** (con al menos 10 notas en el dataset). La Precision@10 de `03c_antes_despues.py` (68,15 % frente a 64,68 % de la popularidad, en 389 usuarios) ordena solo las películas que cada usuario **sí calificó y se reservaron para la prueba**, porque solo en esas se conoce su nota real.

**Para arrancarla basta con un script** (solo necesitas Python 3.12 o superior instalado):

- **Windows 11:** doble clic en `iniciar.bat`.
- **Linux / macOS:** `./iniciar.sh` desde la raíz del repositorio.

La primera vez crea `.venv`, instala `requirements.txt` (unos minutos), te pide un usuario y una contraseña para la web, entrena el modelo y abre `http://localhost:5000` en el navegador. Las siguientes veces arranca directamente. El usuario se guarda solo en tu equipo, en `web/credenciales.toml`, que no se sube a git; para cambiarlo, borra ese archivo y vuelve a ejecutar el script. Para cerrar la web, pulsa Ctrl+C en la ventana del script.

**Perfiles en directo** (`/ensayo`, enlace «En directo» del menú): la «Función completa» pasa sola por los 389 usuarios evaluados, en un minuto, hasta llegar a la Precision@10, y compara los perfiles con el azar (con `/ensayo?auto` empieza sola). Debajo, caso por caso: para cada perfil de K-Means muestra un usuario típico y el peor caso, y revela la nota real de sus películas de prueba en el orden en que las puso el modelo: primero el Top-10 (la Precision@10 vista usuario por usuario) y después el resto de su lista; los usuarios se eligen con una regla fija (mediana y mínimo de aciertos de cada perfil), y se puede abrir a cualquier otro por su número. Guion para la defensa: [guion_perfiles_en_directo.md](WRANGLER/06_presentacion/guion_perfiles_en_directo.md). Los datos van incrustados en `web/static/ensayo.html`; si se vuelve a entrenar o a ejecutar el cuaderno K-Means, se regeneran con `python web/generar_ensayo.py`.

**Explorar MovieLens** (`/ensayo/explorar`, enlazado desde «Perfiles en directo»): cobertura del dataset, las notas de prueba de cualquiera de los 610 usuarios (estimada y real) y un buscador de las 9.742 películas.

**Mapa de estrenos** (`/simulador`, enlazado desde «Perfiles en directo»): simulación de boca a boca inspirada en *Plague Inc.* Cada usuario de MovieLens es un bot: si la película le gusta (nota real o estimada por el modelo, 4★ o más), se la recomienda a otros. Avanza sola y termina cuando el interés pasa tres días por debajo del 10 % de su máximo; con `/simulador?auto` encadena películas sin tocar nada. El mapa tiene 24 ciudades; en nueve películas, la taquilla real de su estreno en cada país (`web/static/contagio-taquilla.json`, con sus fuentes) decide dónde es más fácil convencer. El reparto de usuarios por ciudad y las reglas del contagio son supuestos (están en `web/static/contagio-modelo.js`), así que no predice público real. Mapa: Natural Earth.

Las pruebas se ejecutan con `python web/test_app.py`.

Los pósters vienen de Wikipedia (IMDb id → Wikidata → imagen del artículo). Sus enlaces están en `web/posters.json`, generado con `python web/obtener_posters.py`; las películas sin póster muestran una portada con su título.

## Historial

Hasta el commit `856ab7ad` el proyecto usaba MovieLens 1M. Desde la rama `devlop` todo el repositorio usa ml-latest-small: los cuadernos de clasificación se volvieron a ejecutar sin las variables de sexo y edad, que este conjunto de datos no incluye.
