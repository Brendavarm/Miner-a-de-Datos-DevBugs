"""Busca el póster de cada película en Wikipedia y lo guarda en web/posters.json.

IMDb id (links.csv) → Wikidata (P345) → artículo de Wikipedia en inglés → imagen principal del artículo.
No necesita cuenta ni clave. Se ejecuta una vez (tarda unos minutos):  .venv/bin/python web/obtener_posters.py
Aquí solo se guardan los enlaces: las imágenes las baja y las guarda la web (web/posters.py), de una en una.
"""
import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

import pandas as pd

AQUI = Path(__file__).parent
DESTINO = AQUI / 'posters.json'
UA = {'User-Agent': 'CarteleraMovieLens/1.0 (proyecto academico de mineria de datos)'}
TAM = 330  # ancho del póster en px (suficiente para pantallas 2x en la entrada de 112 px)


def pedir(url, datos=None):
    for intento in range(8):
        try:
            req = urllib.request.Request(url, data=datos, headers=UA | (
                {'Content-Type': 'application/x-www-form-urlencoded', 'Accept': 'application/sparql-results+json'} if datos else {}))
            with urllib.request.urlopen(req, timeout=90) as r:
                return json.load(r)
        except Exception as e:  # red inestable o límite de peticiones (429): esperar lo que pida el servidor
            pedido = getattr(e, 'headers', None) and e.headers.get('Retry-After')
            espera = int(pedido) if pedido and pedido.isdigit() else 15 * (intento + 1)
            print(f'  reintento {intento + 1} en {espera} s: {e}', file=sys.stderr)
            time.sleep(espera)
    raise RuntimeError(f'No se pudo consultar {url}')


def articulos(imdb_ids):
    """imdb 'tt0114709' → título del artículo en en.wikipedia."""
    valores = ' '.join(f'"{i}"' for i in imdb_ids)
    q = f'''SELECT ?imdb ?art WHERE {{ VALUES ?imdb {{ {valores} }} ?item wdt:P345 ?imdb .
            ?art schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> . }}'''
    r = pedir('https://query.wikidata.org/sparql', urllib.parse.urlencode({'query': q}).encode())
    return {b['imdb']['value']: urllib.parse.unquote(b['art']['value'].rsplit('/', 1)[1]).replace('_', ' ')
            for b in r['results']['bindings']}


def imagenes(titulos):
    """título de artículo → URL de la miniatura de su imagen principal (incluye pósters no libres)."""
    r = pedir('https://en.wikipedia.org/w/api.php?' + urllib.parse.urlencode({
        'action': 'query', 'prop': 'pageimages', 'piprop': 'thumbnail', 'pithumbsize': TAM, 'pilicense': 'any',
        'titles': '|'.join(titulos), 'redirects': 1, 'format': 'json', 'formatversion': 2}))['query']
    alias = {x['from']: x['to'] for x in r.get('normalized', []) + r.get('redirects', [])}
    por_titulo = {p['title']: p['thumbnail']['source'].split('?')[0] for p in r.get('pages', []) if 'thumbnail' in p}
    out = {}
    for t in titulos:
        destino = alias.get(alias.get(t, t), alias.get(t, t))  # normalizado y luego redirección
        if destino in por_titulo:
            out[t] = por_titulo[destino]
    return out


def main(limite=None):
    raiz = AQUI.parent / 'anexo_ml-latest-small' / 'ml-latest-small'
    links = pd.read_csv(raiz / 'links.csv').dropna(subset=['imdbId'])
    # primero las más calificadas: si se corta a medias, las importantes ya están
    n = pd.read_csv(raiz / 'ratings.csv').groupby('movieId').size()
    links = links.assign(n=links['movieId'].map(n).fillna(0)).sort_values('n', ascending=False)
    if limite:
        links = links.head(limite)
    imdb = {f"tt{int(i):07d}": int(m) for m, i in zip(links['movieId'], links['imdbId'])}

    ids = list(imdb)
    art = {}
    for k in range(0, len(ids), 250):
        art |= articulos(ids[k:k + 250])
        print(f'Wikidata: {min(k + 250, len(ids))}/{len(ids)} películas, {len(art)} con artículo')
        time.sleep(1)

    titulos = list(dict.fromkeys(art[i] for i in ids if i in art))  # mismo orden: más calificadas primero
    img = {}
    try:
        for k in range(0, len(titulos), 50):
            img |= imagenes(titulos[k:k + 50])
            if k % 1000 == 0:
                print(f'Wikipedia: {min(k + 50, len(titulos))}/{len(titulos)} artículos, {len(img)} con imagen')
            time.sleep(1)  # Wikipedia limita a las peticiones anónimas muy seguidas
    finally:  # aunque se corte, se guarda lo conseguido: la web usa portadas tipográficas para el resto
        posters = {str(imdb[i]): img[t] for i, t in art.items() if t in img}
        if not limite:
            DESTINO.write_text(json.dumps(posters, separators=(',', ':'), sort_keys=True))
        print(f'Guardados: {len(posters)} de {len(imdb)} películas con póster ({len(posters) / len(imdb):.0%}).')
    return posters


if __name__ == '__main__':
    main(int(sys.argv[1]) if len(sys.argv) > 1 else None)
