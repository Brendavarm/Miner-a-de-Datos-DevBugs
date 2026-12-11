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

**Complemento.** K-Means describe a los usuarios, pero no predice. Para eso se entrenó además un **árbol de decisión**, que estima si una película le gustará a alguien (4 estrellas o más): acierta el 70,8 %, frente al 51,8 % de responder siempre lo mismo. Sus ecuaciones están explicadas en el [anexo](#anexo-las-ecuaciones-del-árbol-de-decisión).

---

## 7. Conclusiones

1. **Existen cuatro tipos de usuario**, y cada uno necesita una estrategia distinta.
2. **Los intensivos son la prioridad para cuidar:** son una cuarta parte y dan el 61 % de las calificaciones.
3. **Preparar los datos fue decisivo:** sin eso, una sola característica decidía el 92,6 % del resultado.
4. **Límite:** los grupos se superponen (silueta de 0,210). Describen tendencias, no categorías exactas.

> Sin saber su edad ni su país, la forma de calificar bastó para conocer a los usuarios.

---

## Anexo: las ecuaciones del árbol de decisión

Un árbol de decisión **no tiene una sola ecuación**, como la de una recta ($y = a x + b$). Funciona con reglas del tipo «si… entonces». Su matemática son cinco pasos encadenados:

1. definir qué se predice;
2. preparar los datos de entrada;
3. calcular una probabilidad;
4. decidir con un punto de corte;
5. medir los aciertos.

Los números de este anexo salen del árbol de la web (`web/arbol.py`), con las 20.164 calificaciones de prueba.

### A.1 Qué se predice

Cada calificación se convierte en un «sí» o un «no»:

$$
y = \begin{cases} 1 & \text{si la calificación es de 4 estrellas o más (Me gusta)} \\ 0 & \text{si es menor (No me gusta)} \end{cases}
$$

En los datos, el 48,2 % de las calificaciones son «Me gusta».

### A.2 La entrada principal: la tasa suavizada

El árbol se fija sobre todo en dos datos:

- la **tasa de la persona**, que pesa un 64 %: qué tan seguido le gustan las películas que ve;
- la **tasa de la película**, que pesa un 35 %: qué tan seguido le gusta a la gente.

Las dos se calculan con la misma fórmula:

$$
\text{tasa} = \frac{s + K \cdot g}{n + K}
$$

| Símbolo | Significado | Valor |
|:-:|---|---|
| $n$ | Cuántas películas calificó la persona (o cuántas personas calificaron la película) | Depende del caso |
| $s$ | Cuántas de esas calificaciones fueron «Me gusta» | Depende del caso |
| $g$ | Tasa general de «Me gusta» de todos los datos | 0,482 |
| $K$ | Peso de la tasa general: funciona como 10 votos «imaginarios» con la tasa general | 10 |

**Ejemplo.** Una persona calificó 20 películas y le gustaron 15:

$$
\text{sin suavizar: } \frac{15}{20} = 0{,}75 \qquad\qquad \text{suavizada: } \frac{15 + 10 \cdot 0{,}482}{20 + 10} = \frac{19{,}82}{30} = 0{,}661
$$

**¿Por qué suavizar?** Si alguien calificó una sola película y le gustó, sin suavizar tendría tasa $1/1 = 1$, es decir, «le gusta todo», y eso con un solo dato. Suavizada queda en $(1 + 4{,}82) / 11 = 0{,}53$, cerca de la tasa general.

Con pocos datos, la tasa se queda cerca del promedio. Con muchos datos, manda la historia real de la persona.

### A.3 La probabilidad que entrega el árbol

El árbol reparte las calificaciones de entrenamiento en **64 hojas**, que son grupos definidos por reglas. Por ejemplo: «tasa de la persona mayor que 0,488 y tasa de la película mayor que 0,6».

Para una calificación nueva $x$, el árbol busca en qué hoja cae. Devuelve la proporción de «Me gusta» que hubo en esa hoja durante el entrenamiento:

$$
p(x) = \frac{\text{número de Me gusta en la hoja de } x}{\text{número de calificaciones en esa hoja}}
$$

Escrita como una sola fórmula, es una **función por tramos**. A cada hoja $h$ le corresponde su propia proporción $p_h$:

$$
p(x) = \sum_{h=1}^{64} p_h \cdot \mathbf{1}\left[\, x \in \text{hoja } h \,\right]
$$

$\mathbf{1}[\dots]$ vale 1 si la condición se cumple y 0 si no. Por eso, de los 64 términos de la suma solo uno queda vivo: el de la hoja donde cae $x$.

**Ejemplo del informe.** La persona 477 con la película 356 cae en una hoja donde al 82,4 % le gustó. Por eso $p = 0{,}824$.

#### Cómo elige el árbol sus reglas: el índice de Gini

El índice de Gini mide qué tan **mezclado** está un grupo. Si $p$ es la proporción de «Me gusta» del grupo:

$$
G = 1 - p^2 - (1 - p)^2 = 2\,p\,(1 - p)
$$

- $G = 0$: el grupo es puro. A todos les gustó, o a nadie.
- $G = 0{,}5$: el grupo está mezclado mitad y mitad.

Al empezar, con todos los datos juntos, $G = 2 \cdot 0{,}482 \cdot 0{,}518 \approx 0{,}499$: casi lo más mezclado posible.

En cada paso, el árbol prueba todos los cortes posibles. Para cada uno calcula el Gini promedio de los dos lados, ponderado por su tamaño:

$$
G_{\text{corte}} = \frac{n_{\text{izq}}}{n}\, G_{\text{izq}} + \frac{n_{\text{der}}}{n}\, G_{\text{der}}
$$

Se queda con el corte que deja el $G_{\text{corte}}$ más bajo, es decir, los grupos más «puros». El primer corte elegido fue: tasa de la persona $\le 0{,}488$.

El árbol deja de dividir cuando se cumple alguna de estas dos condiciones:

- llega a 6 niveles de profundidad;
- una división dejaría alguna hoja con menos de 100 calificaciones.

### A.4 La decisión: el punto de corte

La probabilidad se convierte en un veredicto comparándola con un punto de corte $c$:

$$
\hat{y} = \begin{cases} 1 \; (\text{Me gusta}) & \text{si } p(x) > c \\ 0 \; (\text{No me gusta}) & \text{si } p(x) \le c \end{cases}
$$

La web usa $c = 0{,}5$. La diapositiva 6 propone subirlo a $c = 0{,}60$: recomendar solo cuando el árbol está más seguro.

### A.5 Cómo se mide: la matriz de confusión

Cada calificación de prueba cae en una de cuatro casillas:

| | Le gustó ($y = 1$) | No le gustó ($y = 0$) |
|---|:-:|:-:|
| **El árbol dijo Me gusta** ($\hat{y} = 1$) | VP: verdadero positivo | FP: falso positivo |
| **El árbol dijo No me gusta** ($\hat{y} = 0$) | FN: falso negativo | VN: verdadero negativo |

Conteos reales, con $N = 20.164$ calificaciones de prueba:

| Casilla | $c = 0{,}5$ | $c = 0{,}6$ |
|---|--:|--:|
| VP: recomendó y gustó | 6.759 | 5.543 |
| FP: recomendó y **no** gustó (mala recomendación) | 2.923 | 1.942 |
| FN: no recomendó y sí gustó | 2.955 | 4.171 |
| VN: no recomendó y no gustó | 7.527 | 8.508 |

#### Exactitud: de todas las respuestas, cuántas acertó

$$
\text{Exactitud} = \frac{VP + VN}{N}
$$

$$
c = 0{,}5: \;\; \frac{6.759 + 7.527}{20.164} = 70{,}8\,\% \qquad\qquad c = 0{,}6: \;\; \frac{5.543 + 8.508}{20.164} = 69{,}7\,\%
$$

#### Línea base: responder siempre «No me gusta», sin modelo

$$
\text{Línea base} = \frac{VN + FP}{N} = \frac{10.450}{20.164} = 51{,}8\,\%
$$

El árbol supera a la línea base por $70{,}8 - 51{,}8 = 19$ puntos.

#### Precisión: de lo que recomendó, cuánto gustó

$$
\text{Precisión} = \frac{VP}{VP + FP}
$$

$$
c = 0{,}5: \;\; \frac{6.759}{9.682} = 69{,}8\,\% \qquad\qquad c = 0{,}6: \;\; \frac{5.543}{7.485} = 74{,}1\,\%
$$

#### Sensibilidad (recall): de lo que gustó, cuánto recomendó

$$
\text{Sensibilidad} = \frac{VP}{VP + FN}
$$

$$
c = 0{,}5: \;\; \frac{6.759}{9.714} = 69{,}6\,\% \qquad\qquad c = 0{,}6: \;\; \frac{5.543}{9.714} = 57{,}1\,\%
$$

### A.6 Qué se gana y qué se pierde con el corte 0,60

Las malas recomendaciones bajan un 34 %:

$$
\text{Reducción de FP} = \frac{FP_{0,5} - FP_{0,6}}{FP_{0,5}} = \frac{2.923 - 1.942}{2.923} = \frac{981}{2.923} = 33{,}6\,\% \approx 34\,\%
$$

| Medida | $c = 0{,}5$ | $c = 0{,}6$ | Cambio |
|---|--:|--:|---|
| Exactitud | 70,8 % | 69,7 % | Baja 1,1 puntos |
| Precisión | 69,8 % | 74,1 % | Sube 4,3 puntos |
| Sensibilidad | 69,6 % | 57,1 % | Baja 12,5 puntos |
| Malas recomendaciones (FP) | 2.923 | 1.942 | 981 menos |
| Buenas recomendaciones (VP) | 6.759 | 5.543 | 1.216 menos |

**Lectura.** Subir el corte hace al árbol más exigente:

- recomienda menos películas, pero acierta más en las que recomienda (sube la precisión);
- a cambio, deja fuera algunas películas que sí habrían gustado (baja la sensibilidad).

En una lista corta de recomendaciones conviene más no equivocarse que cubrirlo todo, porque siempre sobran candidatas para llenar la lista.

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
