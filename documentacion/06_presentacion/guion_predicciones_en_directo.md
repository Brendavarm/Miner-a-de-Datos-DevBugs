# Predicciones en directo: guion para la defensa

Página: `/ensayo` en la web (enlace «En directo» del menú de la cartelera). También se puede abrir
`web/static/ensayo.html` como archivo, sin conexión, si falla el túnel.

## Qué muestra

El modelo es una **regresión**: estima la nota (de 0,5 a 5★) que cada persona dará a una película.
Para comprobarlo con notas **futuras**, de cada usuario se reservó su **20 % de calificaciones más
reciente**; el modelo aprendió solo con su historial anterior. En esas 19.940 notas futuras se
equivoca de media **0,68★ (MAE)**, con un RMSE de 0,88. Como referencia, estimar cada nota con la
media de la película (popularidad) se equivoca 0,79★, y con la media global, 0,84★.

Debajo hay tres usuarios reales de MovieLens: el **mejor caso**, un **caso típico** y el **peor caso**.
La página revela la nota real de cada una de sus notas futuras al lado de la estimada, empezando por las
que el modelo estimó más alto (las diez primeras son su Top-10, lo que la cartelera le recomendaría).

**Cómo se eligen (regla fija, la aplica `web/generar_ensayo.py`).** Entre los usuarios con al menos 10
notas reservadas: el mejor caso es el de menor error medio (MAE), el típico el más cercano a la mediana
de los 610 usuarios (0,65★) y el peor, el de mayor error. Si empatan, se elige el que tiene más notas
reservadas y después el userId menor. No se eligieron a mano.

| Caso | Usuario | Notas futuras | MAE | Top-10 con 4★ o más |
|---|---|---:|---:|---:|
| Mejor | 171 | 16 | 0,22★ | 10/10 |
| Típico | 226 | 101 | 0,65★ | 8/10 |
| Peor | 567 | 77 | 1,70★ | 0/10 |

Modelo de 64 factores, partición temporal por usuario (`modelo/scripts/particion.py`). Si se vuelve a
entrenar, regenerar con `python web/generar_ensayo.py`: la tabla puede
cambiar y el script se detiene si algo no coincide con el entrenamiento.

## Función completa (un minuto, se maneja sola)

Es lo primero de la página. Se pulsa **Empezar** una vez: pasan los 610 usuarios, en un orden sorteado
con la semilla del modelo, y al final aparece el resultado. Todo son datos reales. Para que empiece sola
al abrir la página: `/ensayo?auto`. Con ×4 dura unos 15 segundos.

| Momento | Qué decir |
|---|---|
| Primeros 12 usuarios (van despacio) | «Cada punto es una persona real. Su lugar dice cuánto se equivocó el modelo, de media, con las notas que puso después: más a la izquierda, mejor. Verde: se equivoca menos que la popularidad». |
| Mientras avanza | «Al principio el error salta; con más usuarios se estabiliza. La línea amarilla es el modelo, la azul es usar la media de cada película y la punteada, la media global». |
| Final | «0,68 estrellas de error: 0,11 menos que la popularidad y 0,16 menos que la media global». |
| Los puntos | «De 610 personas, con 407 el modelo se equivoca menos que la popularidad, con 43 igual y con 160 más. Los de la derecha suelen tener pocas notas o haber cambiado de gusto». |

**Si piden otro usuario:** escribir su número en **Usuario** (o pulsar un punto) y se abre su lista.

## Pasada de 90 segundos

| Tiempo | Acción | Qué decir |
|---|---|---|
| 0 a 20 s | Cartelera: entrar y cambiar entre dos personas. | «Esta es la web que usa el modelo entrenado para estimar qué nota pondría cada persona a películas que todavía no vio, y le recomienda las diez más altas». |
| 20 a 45 s | «En directo», **Ver caso por caso**, **Caso típico** (usuario 226). En **Revelar**, pulsar **3** y después otra vez **3**. | «A la izquierda, la nota que estimó; a la derecha, la que puso de verdad más tarde. *The Departed*: estimó 4,3 y puso 4,5». |
| 45 a 65 s | Pulsar **Todas**: se revelan sus 101 películas. | «En toda su lista se equivoca de media 0,65 estrellas, justo la mediana de los 610 usuarios. De las diez que estimó más alto, le gustaron ocho». |
| 65 a 90 s | **Peor caso** (usuario 567) y **Todas**. | «Aquí falla: 1,70 estrellas de media. En su historial ponía 2,6 de media y en sus 77 notas recientes, 0,8. *Akira*: estimó 3,6 y puso 0,5. Un modelo que aprende del pasado no puede adivinar que alguien empezó a puntuar mucho más bajo». |

**Si hay tiempo, el mejor caso** (usuario 171): MAE 0,22★ en 16 notas. Las cinco primeras (*Reservoir Dogs*,
*Vértigo*…) las estimó en 5★ y les puso 5★.

## Mensaje de rigor (por si preguntan)

- **¿Por qué no todas las películas del dataset?** Una estimación solo se puede comprobar si el usuario
  calificó esa película y la nota quedó reservada para la prueba. Son 19.940 notas en total.
- **¿Por qué las más recientes y no unas al azar?** Porque el objetivo es estimar notas futuras. Con un
  20 % al azar el modelo vería notas posteriores a las que predice y el error saldría más bajo
  (RMSE 0,848 con ese corte, frente a 0,884 con el temporal).
- **¿El modelo siempre gana a la popularidad?** No: se equivoca menos con 407 usuarios, igual con 43 y más
  con 160. Los que pierde suelen tener pocas notas reservadas o haber cambiado de gusto.
- **¿Las 0,11★ de ventaja no son casualidad?** Remuestreando 5.000 veces a los 610 usuarios, la ventaja
  queda entre 0,08 y 0,14★ (intervalo del 95 %, con esta misma partición).
- Las cifras del proyecto son el **RMSE de 0,884 y el MAE de 0,679** en las notas futuras. Como métrica
  secundaria, al usar las notas para recomendar, la **Precision@10 es de 62,60 %** frente a 58,13 % de la
  popularidad, en los 385 usuarios con 10 notas reservadas o más.
- La cartelera y este ensayo usan listas de 10, pero no los mismos candidatos: la cartelera elige
  entre películas **no calificadas**; el ensayo, entre las **calificadas y reservadas para la prueba**,
  porque solo en esas se conoce la nota real.
- Los avisos del caso por caso aparecen con reglas fijas: error de 1 estrella o más, tres primeras de
  4★ o más seguidas, resumen al revelar varias notas juntas y resumen al completar el Top-10. ×1 y ×2
  solo cambian el ritmo, no el orden.

## Origen

La idea y la primera versión del ensayo (página, generador y guion) las preparó el equipo. Esta
versión la integra en Flask, elige los usuarios con la regla de arriba, agrega el peor caso y el
promedio general, y corrige que el aviso de error quedaba visible en la película siguiente. Desde el
11/12/2026 usa la partición temporal, mide el error de la regresión (MAE) en lugar de aciertos y ya no
agrupa a los usuarios por los perfiles de K-Means (antes se llamaba «Perfiles en directo»).
