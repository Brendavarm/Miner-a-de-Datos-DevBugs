# Perfiles en directo: guion para la defensa

Página: `/ensayo` en la web (enlace «En directo» del menú de la cartelera, o el botón al final de la
sección «Árbol»). También se puede abrir `web/static/ensayo.html` como archivo, sin conexión, si falla
el túnel; así funciona igual, pero sin pósters.

## Qué muestra

El **árbol de decisión del proyecto** (6 niveles, 64 reglas, el mismo del cuaderno 08 y del informe)
aplicado a sus **20.164 calificaciones de prueba**, las que no vio al entrenar. Para cada una, el árbol
dice «Me gusta» si la probabilidad supera 0,5; acierta si coincide con lo que la persona calificó
(4★ o más es «Me gusta»).

Las personas se agrupan por su **tasa de «Me gusta»**, la variable que más pesa en el árbol (63,9 %).
Los cortes salen del propio árbol: 0,49 en la raíz y unos 0,34 y 0,66 en los niveles siguientes.

| Grupo | Tasa | Personas | Exactitud del árbol | Caso típico | Peor caso |
|---|---|---:|---:|---|---|
| Exigentes | hasta 0,34 | 87 | 79,0 % | persona 232: 139 de 184 | persona 308: 12 de 27 |
| Moderados | 0,34 a 0,49 | 129 | 65,3 % | persona 83: 21 de 32 | persona 159: 6 de 17 |
| Generosos | 0,49 a 0,66 | 233 | 64,6 % | persona 534: 67 de 104 | persona 528: 5 de 16 |
| Entusiastas | más de 0,66 | 161 | 78,6 % | persona 221: 52 de 65 | persona 551: 10 de 20 |

**Cómo se eligen los casos (regla fija, la aplica `web/generar_ensayo.py`).** Entre quienes tienen al
menos 10 calificaciones de prueba: el caso típico es el de exactitud más cercana a la mediana de su
grupo y el peor caso, el de exactitud más baja. Si empatan, se elige a quien tiene más calificaciones de
prueba y después el número menor. No se eligieron a mano.

Si se cambia el árbol, regenerar con `python web/generar_ensayo.py`: el script se detiene si la exactitud
sumada persona por persona no es la del árbol.

## Función completa (un minuto, se maneja sola)

Es lo primero de la página. Se pulsa **Empezar** una vez: pasan las 609 personas con calificaciones de
prueba, en un orden sorteado con la semilla 777, y al final aparece el resultado. Para que empiece sola
al abrir la página: `/ensayo?auto`. Con ×4 dura unos 15 segundos.

| Momento | Qué decir |
|---|---|
| Primeras 12 personas (van despacio) | «Cada punto es una persona real. Su columna dice cuántas de cada 10 de sus calificaciones de prueba acertó el árbol». |
| Mientras avanza | «Al principio la curva salta; con más personas se estabiliza. La amarilla es el árbol, la azul la regresión logística y la punteada, responder siempre "No me gusta"». |
| Final | «70,85 %: exactamente la exactitud del informe, 19 puntos más que la línea base y 0,4 menos que la regresión logística». |
| Los cuatro grupos | «Acierta cerca del 79 % con Exigentes y Entusiastas, y cerca del 65 % con Moderados y Generosos: a quien casi siempre o casi nunca da "Me gusta" se le adivina mejor». |

En los Exigentes la línea base ya acierta el 78,4 %, así que el árbol apenas la supera (+0,6 puntos).
En los Entusiastas pasa lo contrario: la línea base acierta el 21,5 % y el árbol le saca 57 puntos.
En total, el árbol supera a la línea base con 446 personas, empata con 91 y pierde con 72.

**Si piden otra persona:** escribir su número en **Persona** (o pulsar un punto) y se abre su lista.

## Pasada de 90 segundos

| Tiempo | Acción | Qué decir |
|---|---|---|
| 0 a 20 s | Cartelera, sección **Árbol**: los cuatro casos paso a paso. | «Este es el modelo del proyecto aplicado: qué entra, qué regla se cumple y qué responde. En dos de los cuatro se equivoca, y lo mostramos». |
| 20 a 45 s | **En directo**, grupo **Entusiastas**, caso típico (persona 221). En **Revelar**, pulsar **3**. | «El árbol le da 95 % de "Me gusta" a *Notorious* y a *Amélie*: las calificó con 4 y 5 estrellas. Acierta las tres». |
| 45 a 65 s | Pulsar **Todas**. | «De sus 65 películas de prueba acierta 52. La línea amarilla es la probabilidad del árbol; los puntos verdes, si de verdad le gustó». |
| 65 a 90 s | Grupo **Generosos**, **Peor caso** (persona 528) y **Todas**. | «También mostramos dónde falla: con esta persona acierta 5 de 16. Su tasa es 0,498, pegada al corte de la raíz (0,488): es la zona donde el árbol duda más». |

## Mensaje de rigor (por si preguntan)

- **¿Por qué no todas las calificaciones?** Solo las de prueba: el árbol no las vio al entrenar, y las
  tasas de «Me gusta» de esas filas se calcularon solo con entrenamiento (sin fuga de información).
- **¿Por qué la regresión logística aparece si gana?** Es la comparación del informe: acierta 0,4 puntos
  más, pero el árbol da reglas que se pueden leer y explicar.
- **¿Por qué varias películas tienen la misma probabilidad?** Porque caen en la misma hoja: la
  probabilidad es la proporción de «Me gusta» de esa hoja en entrenamiento. Con 64 hojas hay 64 valores
  posibles; entre empatadas, el orden es por número de película.
- **¿El simulador de estrenos usa esto?** Sí: si un bot no calificó la película, el árbol decide si le
  gusta. Los grupos del panel son los mismos.
- La página **Explorar MovieLens** es del recomendador (otra partición de prueba): no comparar sus
  notas con las de esta página.

## Origen

La idea y la primera versión del ensayo (página, generador y guion) las preparó el equipo, con el
recomendador y los perfiles de K-Means. Esta versión mantiene la página y la función completa, y las
pasa al árbol de decisión, el modelo del proyecto según el informe.
