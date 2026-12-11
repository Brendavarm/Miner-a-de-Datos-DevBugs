# Datos del modelo

La fuente es [MovieLens ml-latest-small](../../datos/ml-latest-small/). Los scripts de modelado leen `ratings.csv` para entrenar y `movies.csv` para mostrar los títulos. El archivo de calificaciones contiene 100.836 filas con `userId`, `movieId`, `rating` y `timestamp`.

La variable objetivo es `rating` y la tarea es de regresión: estimar la nota que cada usuario dará en el futuro. Por eso la partición es temporal por usuario ([particion.py](../../modelo/scripts/particion.py)): su 80 % de notas más antiguo entrena y su 20 % más reciente es la prueba. `timestamp` solo se usa para ordenar ese corte, no como variable del modelo.

Todos los modelos de referencia y la factorización matricial se evalúan con esa misma partición. Para generar las métricas y el modelo, ejecuta `python modelo/scripts/00_entrenar_todo.py` desde la raíz.
