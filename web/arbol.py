"""Árbol de decisión del proyecto, el mismo de WRANGLER/08_arbol_decision/arbol_decision.ipynb.

Se entrena al arrancar la web (unos segundos) con la misma configuración del cuaderno, así que las
cifras que muestra la web son las del informe: exactitud 70,8 % y AUC 0,781 en prueba, 64 hojas.
Si cambia el cuaderno, hay que cambiar también este archivo.
"""
import numpy as np
import pandas as pd
import statsmodels.api as sm
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score, precision_score, recall_score, roc_auc_score
from sklearn.model_selection import KFold, train_test_split
from sklearn.tree import DecisionTreeClassifier

# Misma configuración que el cuaderno (celda de parámetros)
ESTRELLAS_ME_GUSTA = 4
TEST_SIZE = 0.2
RANDOM_STATE = 777
UMBRAL = 0.5
K_SUAVIZADO = 10
N_PARTICIONES = 5
PROFUNDIDADES = [2, 3, 4, 5, 6, 8, 10, 12, 15]
MIN_MUESTRAS_HOJA = 100
EJEMPLOS = [(477, 356), (288, 780), (274, 356), (597, 780)]  # los cuatro casos del informe
# Grupos de personas según la variable que más pesa en el árbol: su tasa de «Me gusta».
# Los cortes salen del propio árbol (ver Arbol.cortes); de menor a mayor tasa.
GRUPOS = ['Exigentes', 'Moderados', 'Generosos', 'Entusiastas']

NOMBRES_GENERO = {
    'Action': 'acción', 'Adventure': 'aventura', 'Animation': 'animación', 'Children': 'infantil', 'Comedy': 'comedia',
    'Crime': 'crimen', 'Documentary': 'documental', 'Drama': 'drama', 'Fantasy': 'fantasía', 'Film_Noir': 'cine negro',
    'Horror': 'terror', 'IMAX': 'IMAX', 'Musical': 'musical', 'Mystery': 'misterio', 'Romance': 'romance',
    'Sci_Fi': 'ciencia ficción', 'Thriller': 'suspenso', 'War': 'bélico', 'Western': 'oeste'}


def _metricas(y, prob):
    clase = (prob > UMBRAL).astype(int)
    return {'exactitud': accuracy_score(y, clase), 'precision': precision_score(y, clase, zero_division=0),
            'recall': recall_score(y, clase), 'f1': f1_score(y, clase, zero_division=0), 'auc': roc_auc_score(y, prob)}


def _intervalo(bajo, alto):
    texto = lambda v: f'{v:.3f}'.replace('.', ',')
    if bajo is None and alto is None:
        return 'cualquiera'
    if bajo is None:
        return 'hasta ' + texto(alto)
    if alto is None:
        return 'más de ' + texto(bajo)
    return f'{texto(bajo)} a {texto(alto)}'


def _nombre_variable(v):
    if v == 'tasa_usuario':
        return 'Tasa de la persona'
    if v == 'tasa_pelicula':
        return 'Tasa de la película'
    if v == 'anio_estreno':
        return 'Año de estreno'
    return 'Género: ' + NOMBRES_GENERO[v.removeprefix('genero_')]


def _generos(serie):
    g = serie.str.get_dummies(sep='|').drop(columns='(no genres listed)', errors='ignore')
    g.columns = ['genero_' + c.replace("'", '').replace('-', '_') for c in g.columns]
    return g


class Arbol:
    UMBRAL = UMBRAL
    GRUPOS = GRUPOS

    def __init__(self, datos):
        ratings = pd.read_csv(datos / 'ratings.csv')
        peliculas = pd.read_csv(datos / 'movies.csv')

        # ── Preparación, igual que el cuaderno ──
        df = ratings.merge(peliculas, on='movieId', how='left')
        df['anio_estreno'] = pd.to_numeric(df['title'].str.extract(r'\((\d{4})\)\s*$')[0])
        df = df[df['anio_estreno'].notna()].copy()
        df['anio_estreno'] = df['anio_estreno'].astype(int)
        df['le_gusta'] = (df['rating'] >= ESTRELLAS_ME_GUSTA).astype(int)
        generos = _generos(df['genres'])
        df = pd.concat([df, generos.astype(int)], axis=1)
        self.columnas_generos = list(generos.columns)
        variables_base = ['anio_estreno'] + self.columnas_generos

        X = df[['userId', 'movieId'] + variables_base]
        y = df['le_gusta']
        X_train, X_test, y_train, y_test = train_test_split(
            X, y, test_size=TEST_SIZE, random_state=RANDOM_STATE, stratify=y)
        X_train, X_test = X_train.copy(), X_test.copy()

        # Tasas de «Me gusta» sin fuga: en train, cada parte con las otras cuatro; en prueba, con todo train
        tasa_global = y_train.mean()
        entrenamiento = X_train[['userId', 'movieId']].assign(le_gusta=y_train)
        particion = np.zeros(len(X_train), dtype=int)
        for numero, (_, filas) in enumerate(KFold(N_PARTICIONES, shuffle=True, random_state=RANDOM_STATE).split(X_train)):
            particion[filas] = numero

        def suavizada(claves, conteo, glob):
            n = claves.map(conteo['n']).fillna(0)
            s = claves.map(conteo['s']).fillna(0)
            return (s + K_SUAVIZADO * glob) / (n + K_SUAVIZADO)

        for clave, nombre in [('userId', 'tasa_usuario'), ('movieId', 'tasa_pelicula')]:
            valores = np.zeros(len(X_train))
            for numero in range(N_PARTICIONES):
                en = particion == numero
                conteo = entrenamiento[~en].groupby(clave)['le_gusta'].agg(n='count', s='sum')
                valores[en] = suavizada(X_train.loc[en, clave], conteo, tasa_global).to_numpy()
            X_train[nombre] = valores
            X_test[nombre] = suavizada(X_test[clave], entrenamiento.groupby(clave)['le_gusta'].agg(n='count', s='sum'),
                                       tasa_global)
        self.variables = ['tasa_usuario', 'tasa_pelicula'] + variables_base
        claves_test = X_test[['userId', 'movieId']]
        X_train, X_test = X_train[self.variables], X_test[self.variables]

        # Profundidad elegida con validación (20 % de train), como en el cuaderno
        X_aj, X_va, y_aj, y_va = train_test_split(X_train, y_train, test_size=0.2, random_state=RANDOM_STATE, stratify=y_train)
        auc_val = {p: roc_auc_score(y_va, DecisionTreeClassifier(max_depth=p, min_samples_leaf=MIN_MUESTRAS_HOJA,
                                                                 random_state=RANDOM_STATE).fit(X_aj, y_aj).predict_proba(X_va)[:, 1])
                   for p in PROFUNDIDADES}
        self.profundidad = max(auc_val, key=auc_val.get)
        self.modelo = DecisionTreeClassifier(max_depth=self.profundidad, min_samples_leaf=MIN_MUESTRAS_HOJA,
                                             random_state=RANDOM_STATE).fit(X_train, y_train)

        prob_train = self.modelo.predict_proba(X_train)[:, 1]
        prob_test = self.modelo.predict_proba(X_test)[:, 1]
        logit = sm.Logit(y_train, sm.add_constant(X_train)).fit(disp=0)
        prob_logit = logit.predict(sm.add_constant(X_test))

        # ── Las reglas: una por hoja, numeradas de izquierda a derecha como en el Anexo A ──
        hoja_train = pd.Series(self.modelo.apply(X_train), index=X_train.index)
        gusta_hoja = y_train.groupby(hoja_train).mean()
        self.reglas = {}  # id de hoja → regla
        for numero, (hoja, limites, otras) in enumerate(self._hojas(), start=1):
            self.reglas[hoja] = {
                'numero': numero,
                'usuario': _intervalo(*limites['tasa_usuario']),
                'pelicula': _intervalo(*limites['tasa_pelicula']),
                'otras': list(otras),
                'casos': int(self.modelo.tree_.n_node_samples[hoja]),
                'gusta_pct': round(float(gusta_hoja[hoja]) * 100, 1),
                'gusta': bool(gusta_hoja[hoja] > UMBRAL),
            }
        assert sum(r['casos'] for r in self.reglas.values()) == len(X_train)
        self.hoja_regla = {h: r['numero'] for h, r in self.reglas.items()}

        # Cada calificación de prueba con lo que respondió el árbol (y la regresión logística, para comparar)
        self.prueba = claves_test.assign(rating=df.loc[X_test.index, 'rating'], le_gusta=y_test,
                                         prob=prob_test, prob_logit=prob_logit.to_numpy(),
                                         regla=[self.hoja_regla[h] for h in self.modelo.apply(X_test)])

        # Cortes de los grupos: el de la raíz y, a cada lado, el promedio de los cortes de la tasa de la
        # persona en los dos niveles siguientes (0,488; ~0,34 y ~0,66 con la semilla 777)
        arbol = self.modelo.tree_
        cortes = [(d, arbol.threshold[n]) for n, d in self._nodos() if d <= 2 and self.variables[arbol.feature[n]] == 'tasa_usuario']
        raiz = next(c for d, c in cortes if d == 0)
        assert self.variables[arbol.feature[0]] == 'tasa_usuario'
        self.cortes = [float(np.mean([c for d, c in cortes if d and c < raiz])), float(raiz),
                       float(np.mean([c for d, c in cortes if d and c > raiz]))]

        # ── Para aplicarlo en la web: tasas con TODO el historial conocido (es lo que sabe el sistema hoy) ──
        glob = df['le_gusta'].mean()
        self._tasa_usuario = suavizada(pd.Series(df['userId'].unique()),
                                       df.groupby('userId')['le_gusta'].agg(n='count', s='sum'), glob)
        self._tasa_usuario.index = df['userId'].unique()
        conteo_p = df.groupby('movieId')['le_gusta'].agg(n='count', s='sum')
        pel = peliculas.set_index('movieId')
        pel['anio_estreno'] = pd.to_numeric(pel['title'].str.extract(r'\((\d{4})\)\s*$')[0])
        pel['tasa_pelicula'] = suavizada(pd.Series(pel.index, index=pel.index), conteo_p, glob)
        self._peliculas = pel[['anio_estreno', 'tasa_pelicula']].join(
            _generos(pel['genres']).reindex(columns=self.columnas_generos, fill_value=0))
        self._tasa_global = glob
        self._titulos = peliculas.set_index('movieId')[['title', 'genres']]

        # ── Lo que se publica ──
        mc = confusion_matrix(y_test, (prob_test > UMBRAL).astype(int))
        imp = pd.Series(self.modelo.feature_importances_, index=self.variables).sort_values(ascending=False)
        info_test = df.loc[y_test.index]
        ejemplos = []
        for usuario, pelicula in EJEMPLOS:
            fila = claves_test.index[(claves_test['userId'] == usuario) & (claves_test['movieId'] == pelicula)][0]
            i = X_test.index.get_loc(fila)
            hoja = int(self.modelo.apply(X_test.iloc[[i]])[0])
            ejemplos.append({'usuario': usuario, 'pelicula': pelicula,
                             'tasa_usuario': round(float(X_test.at[fila, 'tasa_usuario']), 3),
                             'tasa_pelicula': round(float(X_test.at[fila, 'tasa_pelicula']), 3),
                             'prob': round(float(prob_test[i]), 3), 'gusta': bool(prob_test[i] > UMBRAL),
                             'real': float(info_test.at[fila, 'rating']),
                             'acierto': bool((prob_test[i] > UMBRAL) == y_test.at[fila]),
                             'regla': self.reglas[hoja]})
        redondear = lambda m: {k: round(float(v), 6) for k, v in m.items()}  # con 4 decimales 0,708490 se mostraría 70,9 %
        self.publico = {
            'variables': len(self.variables), 'profundidad': self.profundidad, 'hojas': len(self.reglas),
            'hojas_si': sum(r['gusta'] for r in self.reglas.values()), 'min_hoja': MIN_MUESTRAS_HOJA,
            'semilla': RANDOM_STATE, 'umbral': UMBRAL, 'n_train': len(X_train), 'n_test': len(X_test),
            'tasa_gusta': round(float(y.mean()) * 100, 1),
            'base': round(float(max(y_test.mean(), 1 - y_test.mean())), 6),
            'train': redondear(_metricas(y_train, prob_train)), 'test': redondear(_metricas(y_test, prob_test)),
            'logit': redondear(_metricas(y_test, prob_logit)),
            'confusion': {'vn': int(mc[0, 0]), 'fp': int(mc[0, 1]), 'fn': int(mc[1, 0]), 'vp': int(mc[1, 1])},
            'importancia': [{'variable': _nombre_variable(v), 'valor': round(float(x), 4)} for v, x in imp.head(4).items()]
                           + [{'variable': f'Las otras {len(imp) - 4} variables', 'valor': round(float(imp.iloc[4:].sum()), 4)}],
            'ejemplos': ejemplos,
            'reglas': sorted(self.reglas.values(), key=lambda r: r['numero']),
        }

    def _hojas(self, nodo=0, limites=None, otras=()):
        """Recorre el árbol de izquierda a derecha: (hoja, límites de las tasas, otras condiciones)."""
        arbol = self.modelo.tree_
        limites = limites or {'tasa_usuario': (None, None), 'tasa_pelicula': (None, None)}
        if arbol.children_left[nodo] == -1:
            yield nodo, limites, otras
            return
        variable, corte = self.variables[arbol.feature[nodo]], arbol.threshold[nodo]
        for hijo, izquierda in [(arbol.children_left[nodo], True), (arbol.children_right[nodo], False)]:
            nuevos, extra = dict(limites), ()
            if variable in nuevos:
                bajo, alto = nuevos[variable]
                nuevos[variable] = (bajo, corte) if izquierda else (corte, alto)
            elif variable == 'anio_estreno':
                extra = (f'estrenada hasta {int(corte)}' if izquierda else f'estrenada desde {int(corte) + 1}',)
            else:  # género: 0 a la izquierda, 1 a la derecha
                genero = NOMBRES_GENERO[variable.removeprefix('genero_')]
                extra = ('no es de ' + genero if izquierda else 'es de ' + genero,)
            yield from self._hojas(hijo, nuevos, otras + extra)

    def _nodos(self, nodo=0, prof=0):
        """(nodo, profundidad) de los nodos internos."""
        arbol = self.modelo.tree_
        if arbol.children_left[nodo] == -1:
            return
        yield nodo, prof
        yield from self._nodos(arbol.children_left[nodo], prof + 1)
        yield from self._nodos(arbol.children_right[nodo], prof + 1)

    def grupo(self, tasa):
        """Índice en GRUPOS según la tasa de «Me gusta» de la persona."""
        return int(np.searchsorted(self.cortes, tasa, side='left'))

    def rangos(self):
        t = lambda v: f'{v:.2f}'.replace('.', ',')
        c = self.cortes
        return [f'hasta {t(c[0])}', f'{t(c[0])} a {t(c[1])}', f'{t(c[1])} a {t(c[2])}', f'más de {t(c[2])}']

    def para_todos(self, mid, uids):
        """Probabilidad de «Me gusta» de una película para cada persona de uids (None si no tiene año)."""
        fila = self._peliculas.reindex([mid])
        if fila['anio_estreno'].isna().iloc[0]:
            return None
        X = pd.concat([fila] * len(uids), ignore_index=True).assign(
            tasa_usuario=[self.tasa_usuario(u) for u in uids])[self.variables]
        return self.modelo.predict_proba(X)[:, 1]

    def caso(self, uid, poster_de=lambda mid: None):
        """Las calificaciones de prueba de una persona, de la más probable a la menos probable para el árbol."""
        filas = self.prueba[self.prueba['userId'] == uid]
        filas = filas.assign(orden=-filas['prob']).sort_values(['orden', 'movieId'])
        eventos = [{'movie_id': int(f.movieId), 'titulo': str(self._titulos.at[f.movieId, 'title']),
                    'prob': round(float(f.prob), 3), 'real': float(f.rating), 'regla': int(f.regla),
                    'poster': poster_de(int(f.movieId)),
                    'generos': [] if self._titulos.at[f.movieId, 'genres'] == '(no genres listed)'
                    else self._titulos.at[f.movieId, 'genres'].split('|')}
                   for f in filas.itertuples(index=False)]
        acierta = [(e['prob'] > UMBRAL) == (e['real'] >= ESTRELLAS_ME_GUSTA) for e in eventos]
        return {'usuario': int(uid), 'n_prueba': len(eventos), 'aciertos': int(sum(acierta)),
                'gustaron': int(sum(e['real'] >= ESTRELLAS_ME_GUSTA for e in eventos)),
                'tasa_usuario': round(self.tasa_usuario(uid), 3), 'grupo': self.grupo(self.tasa_usuario(uid)),
                'primeras': ''.join('1' if a else '0' for a in acierta[:10]), 'eventos': eventos}

    def tasa_usuario(self, uid):
        return float(self._tasa_usuario.get(uid, self._tasa_global))

    def aplicar(self, uid, mids):
        """Veredicto del árbol para el usuario y cada película: probabilidad, clase y la regla que decide."""
        filas = self._peliculas.reindex(mids)
        validas = filas['anio_estreno'].notna().to_numpy()  # sin año de estreno el árbol no puede responder
        X = filas[validas].assign(tasa_usuario=self.tasa_usuario(uid))[self.variables]
        res = [None] * len(mids)
        if len(X):
            probs = self.modelo.predict_proba(X)[:, 1]
            hojas = self.modelo.apply(X)
            for j, i in enumerate(np.flatnonzero(validas)):
                res[i] = {'prob': round(float(probs[j]), 3), 'gusta': bool(probs[j] > UMBRAL),
                          'tasa_usuario': round(self.tasa_usuario(uid), 3),
                          'tasa_pelicula': round(float(X['tasa_pelicula'].iloc[j]), 3),
                          'regla': self.reglas[int(hojas[j])]}
        return res
