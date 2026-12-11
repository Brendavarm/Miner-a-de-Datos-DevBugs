# Minería de Datos — DevBugs

**Modelo de minería de datos basado en árbol de decisión para predecir la preferencia de los usuarios en la recomendación de películas.** Caso: **MovieLens ml-latest-small (100K)**, con metodología CRISP-DM.

La variable objetivo es **`le_gusta`**: 1 si el usuario calificó la película con 4 estrellas o más, y 0 si no (clasificación). El modelo del proyecto es un **árbol de decisión** con 22 variables (la tasa de «Me gusta» del usuario y de la película, calculadas sin fuga de información, el año de estreno y 19 géneros). En las 20.164 calificaciones de prueba acierta el **70,8 %** (70,5 % de media con diez particiones distintas), 19 puntos más que responder siempre «No me gusta», con un **AUC de 0,781**. Una regresión logística con las mismas variables sirve de comparación (71,3 %, AUC 0,785). Como complementos, K-Means agrupa a los usuarios en cuatro perfiles y la aplicación web recomienda con un modelo adicional de factorización matricial.

Ingeniería de Sistemas — Universidad Franz Tamayo · Docente: Enrique Alejandro Laurel Cossio

## Datos y entregas

La fuente del proyecto es [MovieLens ml-latest-small](anexo_ml-latest-small/ml-latest-small/), con **100.836 calificaciones** de 610 usuarios. La carpeta contiene las calificaciones, el catálogo de películas, las etiquetas y los enlaces.

> **No es el «MovieLens 100K» clásico (`ml-100k`, 943 usuarios, 1998).** Este proyecto usa `ml-latest-small`: 100.836 calificaciones de 610 usuarios sobre 9.742 películas (9.724 con alguna nota), con etiquetas y sin datos demográficos (no trae sexo, edad ni ocupación). En la exposición conviene decir «MovieLens ml-latest-small, unas 100 mil calificaciones». Hasta el commit `856ab7ad` se usaba MovieLens 1M.

| Actividad | Archivo |
|---|---|
| Comprensión del negocio (variable objetivo, métrica y criterios) | [Cuaderno de negocio](WRANGLER/01_comprension_negocio/01_entendimiento_negocio_movielens_100k.ipynb) · [3.1](WRANGLER/01_comprension_negocio/3_1_objetivo_del_negocio.txt) · [3.2](WRANGLER/01_comprension_negocio/3_2_tipo_de_tarea.txt) · [3.3](WRANGLER/01_comprension_negocio/3_3_variable_y_metrica_principal.txt) |
| Análisis exploratorio del Hito 2 | [Cuaderno de EDA](anexo_ml-latest-small/evaluacion_procesual_hito_2.ipynb) |
| **Árbol de decisión (modelo del proyecto)** | [Cuaderno del árbol](WRANGLER/08_arbol_decision/arbol_decision.ipynb): modelo, evaluación, fuga de información, punto de corte, errores, diez semillas y las 64 reglas · [Versión del anexo](anexo_ml-latest-small/arbol_decision_movielens.ipynb) (diagnóstico: tiene fuga de datos) |
| Regresión logística (comparación) | [Cuaderno de regresión](WRANGLER/07_regresion_logistica/regresion_logistica.ipynb) |
| Evaluación grupal CRISP-DM (H3) | [Cuaderno grupal](h3_03_evaluacion1_grupal_proyecto_crisp.ipynb) |
| Respuestas a las 10 preguntas | [Cuaderno de respuestas](eval_respuestas_10_preguntas.ipynb) |
| Agrupamiento con K-Means (complemento) | [Cuaderno del Hito 4](anexo_ml-latest-small/h4_1_kmeans_movielens.ipynb) |
| Recomendador de la web (complemento) | [Entrenamiento](WRANGLER/04_modelado/scripts/00_entrenar_todo.py) · [Panel](WRANGLER/04_modelado/resultados.html) |
| Presentación | [Canva](enlace_canva.txt) |

## Cómo ejecutar

En PowerShell, desde la raíz del repositorio:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe WRANGLER/04_modelado/scripts/00_entrenar_todo.py
```

El árbol de decisión se entrena y evalúa al ejecutar su cuaderno (unos 20 segundos). El entrenamiento del recomendador genera su modelo y sus métricas en `WRANGLER/04_modelado/resultados/`. Para ver el panel, inicia `python -m http.server` en la raíz y abre `http://localhost:8000/WRANGLER/04_modelado/resultados.html`. Para los cuadernos, abre la carpeta del repositorio en VS Code y elige el kernel de `.venv`; cada cuaderno usa rutas relativas a su propia carpeta.

### Web: Cartelera MovieLens

`web/` es una web en Flask. Su parte pública muestra las cifras del dataset ml-latest-small y las métricas del recomendador. La sección **Árbol** muestra el modelo del proyecto en funcionamiento: `web/arbol.py` lo entrena al arrancar (unos 5 segundos) con la misma configuración del cuaderno, así que la web calcula ella misma sus cifras (exactitud 70,8 %, AUC 0,781, matriz de confusión, importancia de las variables). Además, aplica el árbol paso a paso a los cuatro casos del informe y lista sus 64 reglas, numeradas como en el Anexo A. Después de iniciar sesión, recomienda 10 películas a la persona del dataset que elijas: las ordena el modelo adicional de factorización matricial de `WRANGLER/04_modelado`, que estima las estrellas, y en cada película el árbol da su veredicto («Me gusta» o «No me gusta», con su probabilidad) y la regla que lo decide. Para predecir películas que la persona todavía no vio, las tasas de «Me gusta» se calculan con todo el historial del dataset. Si el modelo falta o es más viejo que los scripts de entrenamiento o los datos (por ejemplo, después de un `git pull`), la web lo vuelve a entrenar al arrancar.

La web y la evaluación usan listas de 10, pero no eligen entre las mismas películas. La web elige entre las que la persona **todavía no calificó** (con al menos 10 notas en el dataset). La Precision@10 de `03c_antes_despues.py` (68,15 % frente a 64,68 % de la popularidad, en 389 usuarios) ordena solo las películas que cada usuario **sí calificó y se reservaron para la prueba**, porque solo en esas se conoce su nota real.

**Para arrancarla basta con un script** (solo necesitas Python 3.12 o superior instalado):

- **Windows 11:** doble clic en `iniciar.bat`.
- **Linux / macOS:** `./iniciar.sh` desde la raíz del repositorio.

La primera vez crea `.venv`, instala `requirements.txt` (unos minutos), te pide un usuario y una contraseña para la web, entrena el modelo y abre `http://localhost:5000` en el navegador. Las siguientes veces arranca directamente. El usuario se guarda solo en tu equipo, en `web/credenciales.toml`, que no se sube a git; para cambiarlo, borra ese archivo y vuelve a ejecutar el script. Para cerrar la web, pulsa Ctrl+C en la ventana del script.

**Perfiles en directo** (`/ensayo`, enlace «En directo» del menú): el árbol de decisión sobre sus 20.164 calificaciones de prueba, las que no vio al entrenar. La «Función completa» pasa sola por las 609 personas que tienen alguna, en un minuto, y la exactitud acumulada termina en el 70,8 % del informe, frente al 51,8 % de responder siempre «No me gusta» y el 71,3 % de la regresión logística (con `/ensayo?auto` empieza sola). Las personas se agrupan por su tasa de «Me gusta», con los cortes del propio árbol (Exigentes, Moderados, Generosos y Entusiastas): acierta cerca del 79 % en los extremos y del 65 % en el medio. Debajo, caso por caso: un caso típico y el peor de cada grupo (regla fija: exactitud más cercana a la mediana y la más baja, entre quienes tienen 10 calificaciones de prueba o más), con sus películas ordenadas por la probabilidad del árbol y, al revelarlas, la nota real y si acertó; se puede abrir a cualquier otra persona por su número. Guion para la defensa: [guion_perfiles_en_directo.md](WRANGLER/06_presentacion/guion_perfiles_en_directo.md). Los datos van incrustados en `web/static/ensayo.html` y se regeneran con `python web/generar_ensayo.py`.

**Explorar MovieLens** (`/ensayo/explorar`, enlazado desde «Perfiles en directo»): cobertura del dataset, las notas de prueba del recomendador para cualquiera de los 610 usuarios (estimada y real) y un buscador de las 9.742 películas.

**Mapa de estrenos** (`/simulador`, enlazado desde «Perfiles en directo»): simulación de boca a boca inspirada en *Plague Inc.* Cada usuario de MovieLens es un bot: si la película le gusta, se la recomienda a otros. Si la calificó, decide su nota real (4★ o más); si no, decide el árbol de decisión (probabilidad de «Me gusta» mayor que 0,5). El panel de quién la vio usa los mismos grupos del árbol que «Perfiles en directo». Avanza sola y termina cuando el interés pasa tres días por debajo del 10 % de su máximo; con `/simulador?auto` encadena películas sin tocar nada. El mapa tiene 24 ciudades; en nueve películas, la taquilla real de su estreno en cada país (`web/static/contagio-taquilla.json`, con sus fuentes) decide dónde es más fácil convencer. El reparto de usuarios por ciudad y las reglas del contagio son supuestos (están en `web/static/contagio-modelo.js`), así que no predice público real. Mapa: Natural Earth.

Las pruebas se ejecutan con `python web/test_app.py`.

Los pósters vienen de Wikipedia (IMDb id → Wikidata → imagen del artículo). Sus enlaces están en `web/posters.json`, generado con `python web/obtener_posters.py`; las películas sin póster muestran una portada con su título. El navegador nunca los pide a Wikimedia: los pide a `/poster/<id>` y la web baja cada uno una sola vez, de uno en uno y con pausas, y lo guarda en `web/cache_posters/` (no se sube a git). Así no aparece el error 429 de Wikimedia; si aun así pide esperar, la web respeta la espera y la página reintenta. Al arrancar se bajan en segundo plano los de la portada y las 300 películas más calificadas; para tenerlos todos antes de una presentación: `python web/posters.py` (se puede cortar y seguir otro día).

## Historial

Hasta el commit `856ab7ad` el proyecto usaba MovieLens 1M. Desde la rama `devlop` todo el repositorio usa ml-latest-small: los cuadernos de clasificación se volvieron a ejecutar sin las variables de sexo y edad, que este conjunto de datos no incluye.
