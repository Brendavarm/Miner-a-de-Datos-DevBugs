# Perfiles en directo: guion para la defensa

Página: `/ensayo` en la web (enlace «En directo» del menú de la cartelera). También se puede abrir
`web/static/ensayo.html` como archivo, sin conexión, si falla el túnel.

## Qué muestra

Para cada perfil de K-Means hay dos usuarios reales de MovieLens: un **caso típico** y el **peor caso**.
De cada uno se toman las películas que calificó y que quedaron **reservadas para la prueba** (el modelo
no las vio al entrenar). El modelo las ordena por la nota que predice y la página revela su nota real,
empezando por la primera. Las diez primeras son el Top-10, el mismo cálculo de la Precision@10 de
`03c_antes_despues.py`; después se puede seguir con el resto de su lista (entre 24 y 416 películas por
usuario, 1.066 en los ocho casos).

**Cómo se eligen los usuarios (regla fija, la aplica `web/generar_ensayo.py`).** Entre los usuarios
con al menos 10 notas reservadas (389 en total), el caso típico es el de aciertos más cercanos a la
mediana de su perfil y el peor caso el de menos aciertos. Si empatan, se elige el que tiene más notas
reservadas y después el userId menor. No se eligieron a mano.

| Perfil | Mediana del perfil | Caso típico | Peor caso |
|---|---:|---|---|
| Ocasionales inactivos (286) | 7/10 | usuario 313: 7/10 | usuario 361: 1/10 |
| Intensivos de larga trayectoria (151) | 7/10 | usuario 274: 7/10 | usuario 89: 1/10 |
| Ocasionales recientes con notas altas (156) | 7,5/10 | usuario 495: 7/10 | usuario 47: 2/10 |
| Etiquetadores (17) | 8/10 | usuario 474: 8/10 | usuario 567: 3/10 |

Modelo de 64 factores, partición aleatoria con semilla 42 (20.168 notas de prueba). Si se vuelve a
entrenar o a ejecutar el cuaderno K-Means, regenerar con `python web/generar_ensayo.py`: la tabla puede
cambiar y el script se detiene si algo no coincide con el entrenamiento.

## Función completa (un minuto, se maneja sola)

Es lo primero de la página. Se pulsa **Empezar** una vez: pasan los 389 usuarios evaluados, en un orden
sorteado con la semilla del modelo, y al final aparece el resultado. Todo son datos reales. Para que
empiece sola al abrir la página: `/ensayo?auto`. Con ×4 dura unos 15 segundos.

| Momento | Qué decir |
|---|---|
| Primeros 12 usuarios (van despacio) | «Cada punto es una persona real. Su columna dice cuántas de las diez películas que el modelo puso primero le gustaron». |
| Mientras avanza | «Al principio el promedio salta; con más usuarios se estabiliza. La línea amarilla es el modelo, la azul es recomendar lo popular y la punteada, el azar». |
| Final | «68,15 %: 3,5 puntos más que la popularidad y 13,4 más que el azar». |
| Los cuatro perfiles | «Donde más ayuda es en Etiquetadores e Intensivos. En los Ocasionales recientes gana solo 5 puntos, porque les gusta casi todo: al azar ya aciertan el 66 %». |

| Perfil | Usuarios evaluados | Modelo | Al azar | Diferencia |
|---|---:|---:|---:|---:|
| Ocasionales inactivos | 136 | 63,6 % | 54,6 % | +9,0 |
| Intensivos de larga trayectoria | 150 | 69,5 % | 48,2 % | +21,3 |
| Ocasionales recientes con notas altas | 88 | 71,0 % | 66,0 % | +5,0 |
| Etiquetadores | 15 | 79,3 % | 55,6 % | +23,7 |

**Si piden otro usuario:** escribir su número en **Usuario** (o pulsar un punto) y se abre su lista. Los que
tienen menos de 10 notas reservadas no entran en la Precision@10, y la página lo avisa.

## Pasada de 90 segundos

| Tiempo | Acción | Qué decir |
|---|---|---|
| 0 a 20 s | Cartelera: entrar y cambiar entre dos personas. | «Esta es la web que usa el modelo entrenado para recomendar diez películas que cada persona todavía no vio». |
| 20 a 45 s | «En directo», **Ver caso por caso**, perfil **Ocasionales inactivos**, caso típico (usuario 313). En **Revelar**, pulsar **3** y después otra vez **3**. | Primer grupo: «las tres primeras tuvieron 4 estrellas o más». Segundo grupo, *Rocky*: «el modelo estimó 4,26 y la nota real fue 2: aquí se equivocó por más de dos estrellas». |
| 45 a 65 s | Pulsar **Todas**: se revelan sus 67 películas y quedan a la vista los diez pósters del Top-10. | «Siete de diez, justo la mediana de su perfil. De sus 67 películas le gustó el 48 %, pero en las que el modelo puso primero acierta el 70 %: la curva verde va por encima del azar». |
| 65 a 90 s | **Peor caso** del mismo perfil (usuario 361) y **Todas**. Termina en 1/10. | «También mostramos dónde falla. Con este usuario el modelo ya era prudente: ninguna predicción pasó de 3,8 estrellas. En los 389 usuarios evaluados la precisión es 68,15 %». |

**Si hay tiempo, el caso con más contraste:** perfil **Intensivos de larga trayectoria**, caso típico
(usuario 274), **Todas**. Solo le gustaron 67 de sus 291 películas (23 %) y el modelo puso siete de
ellas entre las diez primeras.

## Mensaje de rigor (por si preguntan)

- **¿Por qué no todas las películas del dataset?** Una predicción solo se puede comprobar si el usuario
  calificó esa película y la nota quedó reservada para la prueba. Son 20.168 notas en total.
- **¿Es mejor que el azar?** Ordenando al azar las películas de cada usuario, la Precision@10 sería
  54,73 % (la proporción media de notas de 4★ o más); el modelo logra 68,15 % en los mismos 389 usuarios.
- «Acierto» se usa solo en el Top-10, que es lo que el modelo recomienda. En el resto de la lista se
  cuenta cuántas le gustaron (4★ o más): que sean pocas al final es lo esperado.

- Los 7/10 o 1/10 son de personas concretas. La cifra del proyecto es la **Precision@10 de 68,15 %**
  frente a 64,68 % de la popularidad, promedio de los 389 usuarios evaluables.
- La cartelera y este ensayo usan listas de 10, pero no los mismos candidatos: la cartelera elige
  entre películas **no calificadas**; el ensayo, entre las **calificadas y reservadas para la prueba**,
  porque solo en esas se conoce la nota real.
- Los perfiles de K-Means se calcularon con el historial completo de cada usuario y aquí sirven solo
  de etiqueta para agrupar los casos.
- Los avisos aparecen con reglas fijas: error de 1 estrella o más, tres primeros aciertos seguidos,
  resumen al revelar varias notas juntas y resumen al completar el Top-10. ×1 y ×2 solo cambian el ritmo, no el orden.

- **¿El modelo siempre gana al azar?** No: lo supera con 301 usuarios, empata con 32 y pierde con 56. De los
  empates, 24 tienen exactamente 10 películas reservadas: ahí cualquier orden da el mismo resultado.
- **¿Los 3,5 puntos sobre la popularidad no son casualidad?** Remuestreando 5.000 veces a los 389 usuarios, la
  diferencia queda entre 2,2 y 4,7 puntos (intervalo del 95 %, con esta misma partición).
- Los Etiquetadores evaluados son solo 15: su +23,7 es llamativo, pero con tan pocos hay que tomarlo con cuidado.

## Origen

La idea y la primera versión del ensayo (página, generador y guion) las preparó el equipo. Esta
versión la integra en Flask, elige los usuarios con la regla de arriba, agrega el peor caso y el
promedio general, y corrige que el aviso de error quedaba visible en la película siguiente.
