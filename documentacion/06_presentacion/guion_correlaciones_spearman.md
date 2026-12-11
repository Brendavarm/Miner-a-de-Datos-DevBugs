# Correlación de Spearman: "Quienes califican más películas exploran más géneros"

Guion y explicación completa de la parte de correlaciones de la presentación.
Análisis de origen: `clases/hito4_kmeans/h4_1_kmeans_movielens.ipynb`, Paso 3.3.

---

## 1. Datos usados

| Dato | Valor |
|---|---|
| Dataset | MovieLens **ml-latest-small** (≈100K), *no* el de 1 millón |
| Calificaciones | 100,836 |
| Usuarios | 610 (cada uno calificó al menos 20 películas) |
| Películas | 9,742 |
| Géneros posibles | 19 |

Para cada usuario se calcularon 8 variables: número de calificaciones, nota promedio,
variación de sus notas, número de etiquetas, días activo, días sin calificar,
año promedio de las películas que vio y **número de géneros distintos que calificó**.

---

## 2. Texto propuesto para la presentación (Canva)

- **Etiqueta:** EXPLORACIÓN DE DATOS · MovieLens Small (610 usuarios, 100,836 calificaciones)
- **Título:** Quienes califican más películas también exploran más géneros
- **Subtítulo:** Un usuario con 20–35 calificaciones ve 14 géneros; uno con más de 170 ve los 19.
- **Gráfico:** `grafico_actividad_vs_generos.png` (barras 14 → 16 → 17 → 19)
- **Número grande:** 0,82
- **Texto bajo el número:** Relación muy fuerte (escala de 0 a 1). Cuanto más califica un usuario, más géneros recorre. Es la relación más alta entre las 8 variables del perfil.
- **Acción recomendada:** Como ambas variables dicen casi lo mismo, al agrupar usuarios con K-Means la "actividad" se contaría dos veces. Probaremos el modelo con y sin "diversidad de géneros" y compararemos los grupos.

El mapa de calor completo (8×8) pasa al anexo, por si se pregunta por las demás variables.

---

## 3. Guion para exponer (≈1 minuto)

> "Antes de agrupar a los usuarios revisamos qué características de su historial se mueven juntas.
> Para eso usamos una correlación, que va de −1 a +1: cerca de +1 significa que dos cosas suben juntas.
>
> La relación más fuerte que encontramos es entre cuántas películas califica una persona y cuántos géneros distintos explora: **0,82**.
>
> En el gráfico se ve con usuarios reales. Dividimos a los 610 usuarios en cuatro grupos de unos 150 según su actividad.
> Los menos activos, con 20 a 35 calificaciones, pasan por 14 géneros. Los más activos, con más de 170, ya recorrieron los 19 géneros del catálogo.
>
> ¿Por qué importa? Porque K-Means agrupa por distancia. Si dos variables dicen lo mismo, la actividad pesa el doble.
> Por eso la acción es comparar el modelo con y sin la diversidad de géneros."

---

## 4. Preguntas que pueden hacer y cómo responder

**¿Qué es la correlación de Spearman?**
Mide si dos variables suben o bajan juntas, pero usando el *orden* (ranking) de los usuarios en vez del valor exacto.

**¿Por qué Spearman y no Pearson?**
Porque el número de calificaciones es muy desigual: la mayoría tiene menos de 170 y algunos llegan a 2,698.
Con Pearson esos pocos usuarios extremos distorsionarían el resultado (Pearson da 0,49; Spearman 0,82).
Spearman solo mira quién está antes en el ranking, así que no se deja arrastrar por los extremos.

**¿0,82 significa que calificar más *causa* ver más géneros?**
No. Es una asociación, no una causa. Es lógico: si ves más películas, es más probable que pases por más géneros.

**¿Por qué el gráfico usa la mediana?**
La mediana es el valor del usuario "del medio" en cada grupo; no se ve afectada por casos raros.

**¿Por qué la diversidad de géneros "tiene techo"?**
Solo existen 19 géneros. La mayoría de usuarios ya calificó 15 o más, así que en los usuarios activos la variable casi no puede crecer.
Por eso termina reflejando sobre todo la actividad del usuario.

**¿Qué otras relaciones hay en el mapa de calor?**
- Días sin calificar ↔ año medio de películas: −0,54 (quien dejó de calificar hace años vio películas más antiguas).
- Nº de calificaciones ↔ días activo: +0,53 (quien lleva más tiempo acumula más calificaciones).
- Nota promedio ↔ variación de notas: −0,42 (quien califica alto usa menos la escala).
- Las demás están cerca de 0.

**¿Entonces quitan la variable?**
Por ahora se mantiene para que los clusters se puedan interpretar, y el sesgo queda documentado en *Limitaciones*.
La mejora propuesta es repetir K-Means sin ella (o con PCA) y comparar los grupos.

---

## 5. Cómo regenerar el gráfico

```bash
python documentacion/06_presentacion/grafico_actividad_vs_generos.py
```
