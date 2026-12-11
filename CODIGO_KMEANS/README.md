# Segmentación de usuarios de MovieLens mediante K-Means

**Proyecto de Minería de Datos · Universidad Privada Franz Tamayo · La Paz, 2026**

**Grupo DevBugs** · Docente: Ing. Enrique Alejandro Laurel Cossio

> **Resultado:** a partir de 100.836 calificaciones, K-Means encontró **cuatro tipos de usuario** entre 610 personas. Cada uno necesita una estrategia distinta.

| Sección | Fase de CRISP-DM | Expone | Diapositiva |
|---|---|---|:-:|
| 1 | Comprensión del negocio | Brenda Lucero Vargas Manzano | 2 |
| 2 | Comprensión de los datos | Jheferson Jhoel Quispe Laura | 3 |
| 3 | Preparación de los datos | Joel René Quispe Ticona | 4 |
| 4 | Modelado | Judith Sasha Cespedes Arias | 5 |
| 5 | Evaluación | Limber Ignacio Romero Urrelo | 6 |
| 6 | Despliegue | Nicol Quilla Apanqui | 7 |

El código completo, ya ejecutado, está en [`kmeans_movielens.ipynb`](kmeans_movielens.ipynb), con las mismas secciones.

---

## 1. Comprensión del negocio

*Expone: Brenda · Diapositiva 2*

**Problema.** No todos los usuarios se comportan igual. El usuario 185 calificó 47 películas en un solo día y no volvió; el 414 calificó 2.698 durante casi 18 años. Si la plataforma no los distingue, los trata igual.

**Objetivo.** Segmentar a los usuarios de MovieLens mediante K-Means y CRISP-DM, para identificar perfiles de comportamiento y proponer una estrategia para cada uno.

**¿Por qué K-Means?** No hay una respuesta conocida que predecir: nadie dijo de antemano qué tipo de usuario es cada persona. Por eso se usa aprendizaje **no supervisado**, que no tiene variable objetivo.

**¿Cómo sabremos si funcionó?**

| Criterio | Meta |
|---|---|
| Cada grupo se distingue en algo | Alguna característica a 0,5 desviaciones o más del promedio |
| Los grupos están separados | Silueta mayor que 0,25 |
| Los grupos son estables | ARI de 0,80 o más al repetir con menos usuarios |

---

## 2. Comprensión de los datos

*Expone: Jheferson · Diapositiva 3*

Se usa **MovieLens ml-latest-small**: 610 usuarios, 9.742 películas y 100.836 calificaciones de 0,5 a 5 estrellas. No trae edad, sexo ni país. No hay valores vacíos ni filas repetidas.

![Usuarios según su tiempo de actividad](figuras/1_dias_de_actividad.png)

**Hallazgo.** 362 de los 610 usuarios (59,3 %) hicieron todas sus calificaciones en menos de un día. Como los datos no dicen quién es cada persona, se decidió agrupar por **comportamiento**.

---

## 3. Preparación de los datos

*Expone: Joel · Diapositiva 4*

K-Means necesita **una fila por usuario**. Las 100.836 calificaciones se resumen en 610 filas con ocho características:

| Característica | Qué mide |
|---|---|
| `NumRatings` | Cuántas películas calificó |
| `MeanRating` | Su nota media: si es generoso o exigente |
| `StdRating` | Si usa toda la escala o da siempre notas parecidas |
| `NumTags` | Cuántas etiquetas escribió |
| `ActiveDays` | Días entre su primera y su última calificación |
| `RecencyDays` | Días que lleva sin calificar |
| `MeanMovieYear` | Año promedio de las películas que vio |
| `GenreDiversity` | Cuántos géneros distintos vio |

K-Means mide **distancias**, así que los números grandes pesan más. Por eso se aplican dos pasos:

1. **Logaritmo** en `NumRatings`, `NumTags` y `ActiveDays`, para que los valores extremos no arrastren a los grupos.
2. **Estandarización**, para que las ocho características queden con promedio 0 y desviación 1.

```python
X = usuarios.copy()
X[['NumRatings', 'NumTags', 'ActiveDays']] = np.log1p(X[['NumRatings', 'NumTags', 'ActiveDays']])
Z = StandardScaler().fit_transform(X)
```

![Peso de cada característica antes y después de preparar los datos](figuras/2_preparacion.png)

**Hallazgo.** Sin preparar los datos, los días sin calificar decidían el 92,6 % del resultado. Después, cada característica pesa 12,5 %.

---

## 4. Modelado

*Expone: Judith · Diapositiva 5*

**Cómo funciona K-Means:**

1. **Ubica** K centros.
2. **Asigna** cada usuario al centro más cercano (distancia euclidiana).
3. **Mueve** cada centro al promedio de su grupo.
4. **Repite** los pasos 2 y 3 hasta que nadie cambia de grupo.

**¿Cuántos grupos?** Se probó de 2 a 10 y se comparó con tres medidas:

```python
pruebas = []
for k in range(2, 11):
    grupos = KMeans(n_clusters=k, n_init=10, random_state=SEMILLA).fit(Z)
    pruebas.append({'K': k, 'WCSS': grupos.inertia_, 'Silueta': silhouette_score(Z, grupos.labels_),
                    'Davies-Bouldin': davies_bouldin_score(Z, grupos.labels_)})
pruebas = pd.DataFrame(pruebas).set_index('K')
```

![Codo, silueta y Davies-Bouldin para cada valor de K](figuras/3_cuantos_grupos.png)

**Decisión: K = 4.** Tiene el mejor índice de Davies-Bouldin (1,419) y cada grupo se puede explicar en una frase. El codo no muestra un quiebre claro. La silueta es algo mayor con K = 2 (0,229 frente a 0,210), pero dos grupos solo separan a quienes califican mucho de quienes califican poco.

```python
modelo = KMeans(n_clusters=4, n_init=10, random_state=SEMILLA)
usuarios['grupo'] = modelo.fit_predict(Z)
```

---

## 5. Evaluación

*Expone: Limber · Diapositiva 6*

### Los cuatro perfiles

| Perfil | Usuarios | % de usuarios | % de calificaciones | Nota media | En una frase |
|---|--:|--:|--:|--:|---|
| **Ocasionales inactivos** | 286 | 46,9 % | 18,7 % | 3,56 | Vinieron una vez y llevan unos 17 años sin calificar |
| **Ocasionales recientes** | 156 | 25,6 % | 10,7 % | 3,99 | Califican poco, con notas altas |
| **Intensivos** | 151 | 24,8 % | **61,0 %** | 3,50 | Califican mucho y de todo |
| **Etiquetadores** | 17 | 2,8 % | 9,6 % | 3,72 | Son pocos, pero escriben el 96,5 % de las etiquetas |

![Porcentaje de usuarios y de calificaciones de cada perfil](figuras/4_perfiles.png)

![Los 610 usuarios, coloreados por perfil](figuras/6_usuarios.png)

### ¿Son buenos los grupos?

Para medir la estabilidad se repite el agrupamiento 50 veces, cada vez sin un 10 % de los usuarios elegido al azar, y se compara con el original mediante el ARI (1 significa que los grupos son idénticos).

| Criterio | Meta | Resultado | ¿Se cumple? |
|---|---|---|:-:|
| Cada grupo se distingue en algo | Alguna característica a 0,5 o más | 4 de 4 grupos | Sí |
| Los grupos están separados | Silueta mayor que 0,25 | 0,210 | No |
| Los grupos son estables | ARI de 0,80 o más | 0,975 de mediana; 48 de 50 pruebas | Sí |

**Lectura.** Se cumplen dos de tres criterios. Los grupos **se superponen**, porque el comportamiento de las personas cambia de a poco y no en saltos. Aun así son **estables**: al quitar usuarios, casi nadie cambia de grupo.

---

## 6. Despliegue

*Expone: Nicol · Diapositiva 7*

| Perfil | Estrategia | Qué hacer | Cómo se mediría |
|---|---|---|---|
| **Ocasionales inactivos** | Recuperarlos | Invitarlos a volver con películas populares | Cuántos vuelven a calificar |
| **Ocasionales recientes** | Retenerlos | Enviarles estrenos e invitarlos a calificar más | Cuántos superan las 100 calificaciones |
| **Intensivos** | Sorprenderlos | Mostrarles películas poco vistas | Variedad de lo que ven |
| **Etiquetadores** | Escucharlos | Usar sus etiquetas para recomendar mejor | Cantidad de etiquetas nuevas |

Son propuestas: todavía no se probaron con usuarios reales.

La lista completa, con el perfil de los 610 usuarios, está en [`perfiles_usuarios.csv`](perfiles_usuarios.csv).

**Aplicación web.** Los perfiles se ven en la web *Cartelera MovieLens* (Flask), en la sección «En directo».

**Complemento.** K-Means describe a los usuarios, pero no predice. Para eso se entrenó además un **árbol de decisión**, que estima si una película le gustará a alguien (4 estrellas o más): acierta el 70,8 %, frente al 51,8 % de responder siempre lo mismo.

---

## 7. Conclusiones

1. **Existen cuatro tipos de usuario**, y cada uno necesita una estrategia distinta.
2. **Los intensivos son la prioridad para cuidar:** son una cuarta parte y dan el 61 % de las calificaciones.
3. **Preparar los datos fue decisivo:** sin eso, una sola característica decidía el 92,6 % del resultado.
4. **Límite:** los grupos se superponen (silueta de 0,210). Describen tendencias, no categorías exactas.

> Sin saber su edad ni su país, la forma de calificar bastó para conocer a los usuarios.

---

## Cómo ejecutarlo

Se necesita Python 3.12 o superior. Desde esta carpeta:

```bash
python -m venv .venv
.venv\Scripts\activate          # en Windows
source .venv/bin/activate       # en Linux o macOS
pip install -r requirements.txt
```

Luego se abre `kmeans_movielens.ipynb` en VS Code, se elige el kernel `.venv` y se pulsa **Ejecutar todo**.

| Archivo | Qué contiene |
|---|---|
| `README.md` | Este documento |
| `kmeans_movielens.ipynb` | Todo el código, en orden y con sus resultados |
| `datos/` | Archivos originales de MovieLens |
| `figuras/` | Gráficos que genera el cuaderno |
| `perfiles_usuarios.csv` | Perfil de cada uno de los 610 usuarios |

---

## Uso de inteligencia artificial

Se usó Claude Code (Anthropic) como apoyo para adaptar el cuaderno de clase al conjunto de datos, escribir y comentar el código, y redactar y ordenar los textos.

**Revisión del grupo:** *por completar.*

## Referencia

Harper, F. M., y Konstan, J. A. (2015). The MovieLens Datasets: History and Context. *ACM Transactions on Interactive Intelligent Systems*, 5(4), 19:1-19:19. https://doi.org/10.1145/2827872
