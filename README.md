# Minería de Datos — DevBugs

Modelo de **regresión** que estima la nota que cada usuario dará a las películas que todavía no calificó, con **MovieLens ml-latest-small (100K)** y metodología CRISP-DM. Con esas notas estimadas, la web le recomienda películas.

Ingeniería de Sistemas — Universidad Franz Tamayo · Docente: Enrique Alejandro Laurel Cossio

## El modelo

- **Variable objetivo:** `rating` r(u,i), de 0,5 a 5 estrellas.
- **Tarea:** regresión. Métrica principal **RMSE**; también MAE.
- **Evaluación de notas futuras:** para cada usuario, su 80 % de calificaciones más antiguo entrena y su 20 % más reciente se reserva como prueba ([particion.py](modelo/scripts/particion.py)). El modelo nunca ve notas posteriores a las que predice.
- **Modelo:** factorización matricial con 64 factores, `r(u,i) = μ + b_u + b_i + p_u · q_i`.

| Modelo | RMSE | MAE |
|---|---:|---:|
| Media global | 1,0688 | 0,8360 |
| Media por usuario | 0,9648 | 0,7486 |
| Media por película (popularidad) | 1,0227 | 0,7867 |
| Media + sesgos (μ + b_u + b_i) | 0,9010 | 0,6919 |
| **Factorización matricial (k=64)** | **0,8840** | **0,6792** |

Medido en las 19.940 notas más recientes. Cumple los umbrales del proyecto (RMSE ≤ 0,90 y MAE ≤ 0,70) y reduce el RMSE un 13,6 % frente a recomendar por popularidad. Detalle y decisiones: [modelo/LEEME.txt](modelo/LEEME.txt).

## Estructura

```
datos/ml-latest-small/   datos de MovieLens (ratings, movies, tags, links)
modelo/                  el modelo de regresión: scripts, resultados y paneles
documentacion/           CRISP-DM: negocio, datos, preparación, evaluación, presentación
web/                     web en Flask: cartelera, Predicciones en directo y simulador
clases/                  entregas del curso, cada una en su carpeta
iniciar.sh / .bat / .py  arranque de la web en un paso
```

> **No es el «MovieLens 100K» clásico (`ml-100k`, 943 usuarios, 1998).** Este proyecto usa `ml-latest-small`: 100.836 calificaciones de 610 usuarios sobre 9.742 películas (9.724 con alguna nota), con etiquetas y sin datos demográficos (no trae sexo, edad ni ocupación). En la exposición conviene decir «MovieLens ml-latest-small, unas 100 mil calificaciones». Hasta el commit `856ab7ad` se usaba MovieLens 1M.

### Entregas de clase

Son trabajos del curso con su propio enfoque; no forman parte del modelo de regresión.

| Actividad | Archivo |
|---|---|
| Hito 2: análisis exploratorio | [Cuaderno de EDA](clases/hito2_eda/evaluacion_procesual_hito_2.ipynb) · [script y salidas](clases/hito2_eda/) |
| Hito 3: evaluación grupal CRISP-DM | [Cuaderno grupal](clases/hito3_crisp/h3_03_evaluacion1_grupal_proyecto_crisp.ipynb) · [Respuestas a las 10 preguntas](clases/hito3_crisp/eval_respuestas_10_preguntas.ipynb) |
| Hito 3: clasificación con regresión logística | [Cuaderno](clases/hito3_regresion_logistica/regresion_logistica.ipynb) |
| Hito 3: clasificación con árbol de decisión | [Cuaderno](clases/hito3_arbol_decision/arbol_decision.ipynb) · [Versión del anexo](clases/hito3_arbol_decision/arbol_decision_movielens.ipynb) (diagnóstico: tiene fuga de datos) |
| Hito 4: segmentación con K-means | [Cuaderno](clases/hito4_kmeans/h4_1_kmeans_movielens.ipynb) |
| Presentación | [Canva](documentacion/06_presentacion/enlace_canva.txt) |

Los cuadernos leen los datos de `datos/ml-latest-small/` con rutas relativas a su propia carpeta y guardan sus salidas en una subcarpeta `output*` que no se sube a git. 

## Cómo ejecutar

En PowerShell, desde la raíz del repositorio:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe modelo/scripts/00_entrenar_todo.py
```

El entrenamiento genera el modelo y las métricas en `modelo/resultados/`. Para ver el panel, inicia `python -m http.server` en la raíz y abre `http://localhost:8000/modelo/resultados.html`. Para los cuadernos, abre la carpeta del repositorio en VS Code y elige el kernel de `.venv`.

### Web: Cartelera MovieLens

`web/` es una web en Flask. Su parte pública muestra las cifras del dataset ml-latest-small y el error del modelo. Después de iniciar sesión, estima la nota que la persona del dataset que elijas pondría a cada película que no vio y le recomienda las 10 más altas. Si el modelo falta o es más viejo que los scripts de entrenamiento o los datos (por ejemplo, después de un `git pull`), la web lo vuelve a entrenar al arrancar.

La web y la evaluación usan listas de 10, pero no eligen entre las mismas películas. La web elige entre las que la persona **todavía no calificó** (con al menos 10 notas en el dataset). La Precision@10 de `03c_antes_despues.py` (62,60 % frente a 58,13 % de la popularidad, en 385 usuarios) ordena solo las notas futuras que cada usuario **sí calificó y se reservaron para la prueba**, porque solo en esas se conoce su nota real.

**Para arrancarla basta con un script** (solo necesitas Python 3.12 o superior instalado):

- **Windows 11:** doble clic en `iniciar.bat`.
- **Linux / macOS:** `./iniciar.sh` desde la raíz del repositorio.

La primera vez crea `.venv`, instala `requirements.txt` (unos minutos), te pide un usuario y una contraseña para la web, entrena el modelo y abre `http://localhost:5000` en el navegador. Las siguientes veces arranca directamente. El usuario se guarda solo en tu equipo, en `web/credenciales.toml`, que no se sube a git; para cambiarlo, borra ese archivo y vuelve a ejecutar el script. Para cerrar la web, pulsa Ctrl+C en la ventana del script.

**Predicciones en directo** (`/ensayo`, enlace «En directo» del menú): en la «Función completa» pasa sola por los 610 usuarios, en un minuto, y muestra cuánto se equivoca el modelo con las notas futuras de cada uno (MAE) frente a usar la media de cada película o la media global, hasta llegar a 0,68★ frente a 0,79★ y 0,84★ (con `/ensayo?auto` empieza sola). Debajo, caso por caso: el mejor caso, un caso típico y el peor caso, elegidos con una regla fija (MAE más bajo, más cercano a la mediana y más alto, entre los que tienen 10 notas futuras o más); revela la nota real de sus notas futuras junto a la estimada, y se puede abrir a cualquier otro usuario por su número. Guion para la defensa: [guion_predicciones_en_directo.md](documentacion/06_presentacion/guion_predicciones_en_directo.md). Los datos van incrustados en `web/static/ensayo.html`; si se vuelve a entrenar, se regeneran con `python web/generar_ensayo.py`.

**Explorar MovieLens** (`/ensayo/explorar`, enlazado desde «Predicciones en directo»): cobertura del dataset, las notas de prueba de cualquiera de los 610 usuarios (estimada y real) y un buscador de las 9.742 películas.

**Simulador de estrenos** (`/simulador`, enlazado desde «Predicciones en directo»): eliges una película y el modelo estima qué nota le pondría cada una de las 610 personas (o usa su nota real si ya la calificó). Un histograma muestra esas notas y un mapa, cómo se propaga el boca a boca: quien le pondría 3★ o menos no la recomienda, con 4★ la recomienda a veces y con 5★ siempre que puede. Así, una película con nota estimada baja no pasa del estreno y una de 4★ o más llega a casi todos. Solo hay un buscador y un botón; con `/simulador?auto` encadena nueve películas sin tocar nada. Las ciudades se sortean (MovieLens no dice de dónde es cada persona) y el ritmo de las conversaciones es un supuesto (`web/static/contagio-modelo.js`), así que no predice público real. Mapa: Natural Earth.

Las pruebas se ejecutan con `python web/test_app.py` y, las del simulador, con `node web/prueba_contagio.mjs`.

Los pósters vienen de Wikipedia (IMDb id → Wikidata → imagen del artículo). Sus enlaces están en `web/posters.json`, generado con `python web/obtener_posters.py`. El navegador no los pide a Wikimedia (que responde 429 si llegan muchas peticiones seguidas): los sirve Flask en `/poster/<id>`, que baja cada uno una sola vez y lo guarda en `web/cache_posters/` (no se sube a git). Las películas sin póster, o si Wikimedia no responde, muestran una portada con su título.

## Historial

Hasta el commit `856ab7ad` el proyecto usaba MovieLens 1M. Desde la rama `devlop` todo el repositorio usa ml-latest-small: los cuadernos de clasificación se volvieron a ejecutar sin las variables de sexo y edad, que este conjunto de datos no incluye.

El 11/12/2026 el proyecto se reorganizó en `datos/`, `modelo/`, `documentacion/`, `web/` y `clases/` (antes `WRANGLER/` y `anexo_ml-latest-small/`), y la evaluación pasó de un 20 % aleatorio de las notas a la partición temporal por usuario. Con el corte aleatorio el modelo obtenía RMSE 0,8478; ese número era más optimista porque el modelo veía notas posteriores a las que tenía que predecir.
