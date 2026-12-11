'use strict';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const NUM = new Intl.NumberFormat('es-ES', { useGrouping: 'always' });
const fmt = (n) => NUM.format(n);
const dec = (n, d = 2) => n.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CSS = getComputedStyle(document.documentElement);
const color = (v) => CSS.getPropertyValue(v).trim();
const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;

const GENEROS_ES = {
  Action: 'Acción', Adventure: 'Aventura', Animation: 'Animación', Children: 'Infantil', Comedy: 'Comedia',
  Crime: 'Crimen', Documentary: 'Documental', Drama: 'Drama', Fantasy: 'Fantasía', 'Film-Noir': 'Cine negro',
  Horror: 'Terror', IMAX: 'IMAX', Musical: 'Musical', Mystery: 'Misterio', Romance: 'Romance',
  'Sci-Fi': 'Ciencia ficción', Thriller: 'Suspense', War: 'Bélica', Western: 'Western',
};
const genero = (g) => GENEROS_ES[g] || g;

/* ── Pósters ──────────────────────────────────────────── */
// alt="" porque el título siempre está escrito al lado: el póster no añade información para un lector de pantalla.
const portadaVacia = (titulo, clase) => {
  const texto = /poster-(mini|fav)/.test(clase) ? titulo.trim().charAt(0) : titulo; // en miniatura solo cabe la inicial
  return `<span class="poster poster-vacio ${clase}" aria-hidden="true"><span>${esc(texto)}</span></span>`;
};
function poster(p, clase = '') {
  if (!p.poster) return portadaVacia(p.titulo, clase);
  return `<img class="poster ${clase}" src="${esc(p.poster)}" alt="" width="200" height="300"
    loading="lazy" decoding="async" referrerpolicy="no-referrer" data-titulo="${esc(p.titulo)}">`;
}
// Si una imagen no carga (enlace roto, sin conexión), se cambia por la portada tipográfica.
document.addEventListener('error', (e) => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement) || !img.classList.contains('poster')) return;
  const clase = [...img.classList].filter((c) => c !== 'poster').join(' ');
  img.outerHTML = portadaVacia(img.dataset.titulo || '', clase);
}, true);

async function api(url, opciones = {}) {
  const r = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opciones });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(datos.error || `El servidor respondió ${r.status}.`), { status: r.status });
  return datos;
}

/* ── Gráficos ─────────────────────────────────────────── */
const graficos = {};

function configurarChart() {
  Chart.defaults.color = color('--tenue');
  Chart.defaults.font.family = color('--texto');
  Chart.defaults.font.size = 13;
  Chart.defaults.borderColor = 'rgba(189,179,209,.12)';
  Chart.defaults.plugins.legend.display = false; // una sola serie: el título del panel la nombra
  Object.assign(Chart.defaults.plugins.tooltip, {
    backgroundColor: color('--sala'), borderColor: color('--borde'), borderWidth: 1,
    titleColor: color('--luz'), bodyColor: color('--luz'), padding: 10, cornerRadius: 8, displayColors: false,
  });
  Chart.defaults.maintainAspectRatio = false;
}

function tablaDatos(id, cabeceras, filas) {
  const destino = $(`[data-tabla="${id}"]`);
  if (!destino) return;
  destino.innerHTML = `<details class="tabla"><summary>Ver los datos en una tabla</summary><div class="tabla-scroll"><table>
    <thead><tr>${cabeceras.map((c) => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead>
    <tbody>${filas.map((f) => `<tr>${f.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody>
  </table></div></details>`;
}

function barras(id, etiquetas, valores, { horizontal = false, colores, formato = fmt, formatoEje = formato, eje = {}, saltar = false } = {}) {
  graficos[id]?.destroy();
  const ejeValor = { beginAtZero: true, grid: { color: 'rgba(189,179,209,.10)' }, border: { display: false }, ticks: { callback: (v) => formatoEje(v) }, ...eje };
  const ejeCat = { grid: { display: false }, border: { color: color('--borde') }, ticks: saltar ? { autoSkip: true, maxRotation: 0 } : { autoSkip: false } };
  graficos[id] = new Chart($(`#${id}`), {
    type: 'bar',
    data: {
      labels: etiquetas,
      datasets: [{
        data: valores, backgroundColor: colores || color('--ambar'), hoverBackgroundColor: color('--bombilla'),
        borderRadius: 4, borderSkipped: 'start', barPercentage: 0.82, categoryPercentage: 0.9,
      }],
    },
    options: {
      indexAxis: horizontal ? 'y' : 'x',
      animation: reducido ? false : { duration: 500 },
      scales: horizontal ? { x: ejeValor, y: ejeCat } : { x: ejeCat, y: ejeValor },
      plugins: { tooltip: { callbacks: { label: (c) => formato(c.parsed[horizontal ? 'x' : 'y']) } } },
    },
  });
}

function linea(id, etiquetas, valores) {
  graficos[id]?.destroy();
  graficos[id] = new Chart($(`#${id}`), {
    type: 'line',
    data: {
      labels: etiquetas,
      datasets: [{
        data: valores, borderColor: color('--ambar'), borderWidth: 2, tension: 0, // sin suavizado: una curva inventaría valores entre años
        pointRadius: 0, pointHoverRadius: 6, pointHoverBackgroundColor: color('--bombilla'), pointHitRadius: 12,
        fill: { target: 'origin', above: 'rgba(210,142,5,.12)' },
      }],
    },
    options: {
      animation: reducido ? false : { duration: 600 },
      interaction: { mode: 'index', intersect: false },
      scales: {
        x: { grid: { display: false }, border: { color: color('--borde') }, ticks: { maxTicksLimit: 12 } },
        y: { beginAtZero: true, grid: { color: 'rgba(189,179,209,.10)' }, border: { display: false }, ticks: { callback: (v) => fmt(v) } },
      },
      plugins: { tooltip: { callbacks: { label: (c) => `${fmt(c.parsed.y)} calificaciones` } } },
    },
  });
}

/* ── Panel público ────────────────────────────────────── */
function pintarCifras(r) {
  $('#hero-sub').textContent = `Explora ${fmt(r.ratings)} calificaciones reales de MovieLens y mira cómo el árbol de decisión del proyecto predice si a cada una de sus ${fmt(r.usuarios)} personas le gustará una película.`;
  $('#cifras-intro').textContent = `GroupLens recogió estas calificaciones entre ${r.desde} y ${r.hasta} en movielens.org. Cada persona calificó al menos ${r.min_por_usuario} películas.`;
  const items = [
    [fmt(r.ratings), 'calificaciones'],
    [fmt(r.peliculas), 'películas', `${fmt(r.peliculas_calificadas)} con alguna nota`],
    [fmt(r.usuarios), 'personas', `mediana de ${dec(r.mediana_por_usuario, 1)} notas cada una`],
    [fmt(r.tags), 'etiquetas escritas', `${fmt(r.sin_tags)} películas sin ninguna`],
    [dec(r.media, 2), 'nota media', 'sobre 5 estrellas'],
    [`${dec(r.densidad, 1)} %`, 'de la matriz llena', 'pares persona–película con nota'],
    [r.generos, 'géneros'],
    [`${r.hasta - r.desde + 1} años`, 'de historia', `${r.desde} a ${r.hasta}`],
  ];
  const dl = $('#cifras-lista');
  dl.innerHTML = items.map(([v, t, s]) => `<div><dd>${v}</dd><dt>${t}${s ? `<small>${s}</small>` : ''}</dt></div>`).join('');
  dl.removeAttribute('aria-busy');
}

/* ── Cinta de películas: avanza sola, se mueve a mano y abre la presentación ── */
const fichasTira = new Map();

function pintarTira(peliculas) {
  peliculas.forEach((p) => fichasTira.set(p.id, p));
  const fotograma = (p, copia) => `<li class="fotograma"${copia ? ' aria-hidden="true"' : ''}>
    <button type="button" class="fotograma-btn" data-peli="${p.id}"${copia ? ' tabindex="-1"' : ''}
      aria-label="${esc(p.titulo)}${p.anio ? `, ${p.anio}` : ''}: ver presentación">${poster(p, 'poster-tira')}</button></li>`;
  // segunda copia (oculta a lectores de pantalla y al tabulador) para que el bucle no tenga final
  $('#tira').innerHTML = peliculas.map((p) => fotograma(p, false)).join('') + peliculas.map((p) => fotograma(p, true)).join('');

  const ventana = $('#tira-ventana');
  const mitad = () => $('#tira').scrollWidth / 2;
  const envolver = (x) => ((x % mitad()) + mitad()) % mitad();
  let pos = 0, encima = false, pausada = reducido, arrastre = null, recienArrastrado = false;
  const mover = (x) => { pos = envolver(x); ventana.scrollLeft = pos; };

  // Movimiento automático: se detiene con el puntero o el foco encima, con la presentación abierta o en pausa.
  (function paso() {
    if (Math.abs(ventana.scrollLeft - pos) > 2) pos = ventana.scrollLeft; // la persona la movió a mano
    if (!pausada && !encima && !arrastre && !$('#dlg-peli').open) mover(pos + 0.5);
    requestAnimationFrame(paso);
  })();
  ventana.addEventListener('scroll', () => {
    if (!arrastre && (ventana.scrollLeft <= 0 || ventana.scrollLeft >= mitad())) mover(ventana.scrollLeft);
  }, { passive: true });
  ['mouseenter', 'focusin'].forEach((ev) => ventana.addEventListener(ev, () => { encima = true; }));
  ['mouseleave', 'focusout'].forEach((ev) => ventana.addEventListener(ev, () => { encima = false; }));

  // Botones: un salto de unos tres pósters; antes se recoloca en la copia para no chocar con el borde.
  const saltar = (dir) => {
    const paso = Math.min(ventana.clientWidth * 0.8, 330);
    if (dir < 0 && ventana.scrollLeft < paso) mover(ventana.scrollLeft + mitad());
    if (dir > 0 && ventana.scrollLeft + paso >= mitad()) mover(ventana.scrollLeft - mitad());
    ventana.scrollBy({ left: dir * paso, behavior: reducido ? 'auto' : 'smooth' });
  };
  $('#tira-ant').addEventListener('click', () => saltar(-1));
  $('#tira-sig').addEventListener('click', () => saltar(1));

  const boton = $('#tira-pausa');
  const pintarPausa = () => {
    boton.setAttribute('aria-pressed', pausada);
    boton.textContent = pausada ? 'Reanudar' : 'Pausar';
  };
  pintarPausa();
  boton.addEventListener('click', () => { pausada = !pausada; pintarPausa(); });

  // Arrastrar con el ratón (en táctil y trackpad el desplazamiento nativo ya funciona).
  ventana.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    arrastre = { x: e.clientX, inicio: ventana.scrollLeft, movido: false };
  });
  window.addEventListener('pointermove', (e) => {
    if (!arrastre) return;
    const dx = e.clientX - arrastre.x;
    if (Math.abs(dx) > 5) { arrastre.movido = true; ventana.classList.add('arrastrando'); }
    if (arrastre.movido) mover(arrastre.inicio - dx);
  });
  window.addEventListener('pointerup', () => {
    if (!arrastre) return;
    recienArrastrado = arrastre.movido;
    arrastre = null;
    ventana.classList.remove('arrastrando');
  });
  ventana.addEventListener('dragstart', (e) => e.preventDefault()); // sin "fantasma" de la imagen al arrastrar

  ventana.addEventListener('click', (e) => {
    const b = e.target.closest('[data-peli]');
    if (!b) return;
    if (recienArrastrado) { recienArrastrado = false; return; } // soltar tras arrastrar no abre la ficha
    abrirPelicula(Number(b.dataset.peli));
  });
}

/* ── Presentación de una película ─────────────────────── */
const dlgPeli = $('#dlg-peli');
let peliPedida = 0;

function htmlPelicula(p, estado) {
  const meta = [p.anio, p.generos.map(genero).join(', ')].filter(Boolean).join(' / ');
  let sinopsis;
  if (estado === 'cargando') sinopsis = '<p class="peli-sinopsis peli-cargando">Cargando el resumen…</p>';
  else if (p.sinopsis) {
    sinopsis = `<p class="peli-sinopsis"${p.sinopsis.idioma === 'en' ? ' lang="en"' : ''}>${esc(p.sinopsis.texto)}</p>
      <p class="peli-fuente">Resumen de Wikipedia${p.sinopsis.idioma === 'en' ? ' en inglés: no hay artículo en español' : ''}.
      <a href="${esc(p.sinopsis.url)}" target="_blank" rel="noopener noreferrer">Leer el artículo<span class="sr"> (se abre en otra pestaña)</span></a></p>`;
  } else sinopsis = '<p class="peli-sinopsis peli-cargando">No hay resumen disponible ahora mismo. Prueba de nuevo más tarde o consulta la ficha en IMDb.</p>';

  return `
    <button class="peli-cerrar" type="button" data-cerrar aria-label="Cerrar la presentación">&times;</button>
    ${poster(p, 'poster-grande').replace('loading="lazy"', '')}
    <div class="peli-texto">
      <h2 id="peli-titulo">${esc(p.titulo)}</h2>
      <p class="peli-meta">${esc(meta)}</p>
      ${sinopsis}
      <dl class="peli-cifras">
        <div><dt>calificaciones</dt><dd>${fmt(p.n)}</dd></div>
        <div><dt>nota media</dt><dd>${p.media == null ? '—' : dec(p.media, 2)}</dd></div>
        ${p.puesto ? `<div><dt>puesto por notas</dt><dd>${fmt(p.puesto)}.º</dd></div>` : ''}
      </dl>
      ${p.etiquetas?.length ? `<h3 class="peli-sub">Etiquetas de la comunidad</h3><ul class="chips" lang="en">${p.etiquetas.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
      <div class="peli-acciones">
        ${p.imdb ? `<a class="btn btn-secundario" href="${esc(p.imdb)}" target="_blank" rel="noopener noreferrer">Ver en IMDb<span class="sr"> (se abre en otra pestaña)</span></a>` : ''}
        <button class="btn btn-primario" type="button" data-cerrar>Cerrar</button>
      </div>
    </div>`;
}

async function abrirPelicula(id) {
  const yo = ++peliPedida;
  const base = fichasTira.get(id) || { id, titulo: '', generos: [], n: 0 };
  $('#peli-contenido').innerHTML = htmlPelicula(base, 'cargando'); // se abre al instante con lo que ya se sabe
  dlgPeli.showModal();
  try {
    const p = await api(`/api/pelicula/${id}`);
    if (yo === peliPedida && dlgPeli.open) {
      $('#peli-contenido').innerHTML = htmlPelicula(p);
      $('.peli-cerrar', dlgPeli).focus(); // el contenido se reemplazó: el foco vuelve al botón de cerrar
    }
  } catch (e) {
    if (yo === peliPedida) $('.peli-cargando', dlgPeli).textContent = `No se pudo cargar la ficha: ${e.message}`;
  }
}

dlgPeli.addEventListener('click', (e) => {
  if (e.target === dlgPeli || e.target.closest('[data-cerrar]')) dlgPeli.close(); // clic fuera o en cerrar
});

function pintarNotas(dist) {
  const moda = dist.reduce((a, b) => (b.n > a.n ? b : a));
  const total = dist.reduce((s, d) => s + d.n, 0);
  $('#nota-moda').textContent = `La nota más usada es ${dec(moda.rating, 1)} estrellas: ${dec(moda.n / total * 100, 1)} % del total.`;
  const etq = dist.map((d) => dec(d.rating, 1));
  barras('g-notas', etq, dist.map((d) => d.n));
  tablaDatos('g-notas', ['Nota', 'Calificaciones'], dist.map((d, i) => [etq[i], fmt(d.n)]));
}

function pintarAnios(anios) {
  linea('g-anios', anios.map((a) => a.anio), anios.map((a) => a.n));
  tablaDatos('g-anios', ['Año', 'Calificaciones'], anios.map((a) => [a.anio, fmt(a.n)]));
}

const MEDIDAS = {
  peliculas: { titulo: 'Películas por género', fmt },
  ratings: { titulo: 'Calificaciones por género', fmt },
  media: { titulo: 'Nota media por género', fmt: (v) => dec(v, 2), eje: { max: 5 } },
};

function pintarGeneros(generos, medida = 'peliculas') {
  const m = MEDIDAS[medida];
  const orden = [...generos].sort((a, b) => b[medida] - a[medida]);
  $('#gen-sub').textContent = m.titulo;
  barras('g-generos', orden.map((g) => genero(g.genero)), orden.map((g) => g[medida]), { horizontal: true, formato: m.fmt, eje: m.eje });
  tablaDatos('g-generos', ['Género', m.titulo.split(' por')[0]], orden.map((g) => [genero(g.genero), m.fmt(g[medida])]));
}

function activarSegmentado(generos) {
  const botones = $$('.segmentado button');
  botones.forEach((b, i) => {
    b.tabIndex = b.getAttribute('aria-checked') === 'true' ? 0 : -1;
    b.addEventListener('click', () => elegir(b));
    b.addEventListener('keydown', (e) => {
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!d) return;
      e.preventDefault();
      const otro = botones[(i + d + botones.length) % botones.length];
      elegir(otro); otro.focus();
    });
  });
  function elegir(b) {
    botones.forEach((x) => { x.setAttribute('aria-checked', x === b); x.tabIndex = x === b ? 0 : -1; });
    pintarGeneros(generos, b.dataset.medida);
  }
}

function pintarDecadas(decadas) {
  barras('g-decadas', decadas.map((d) => d.decada), decadas.map((d) => d.peliculas), { saltar: true });
  tablaDatos('g-decadas', ['Década', 'Películas'], decadas.map((d) => [d.decada, fmt(d.peliculas)]));
}

function filaRanking(p, valor, sub) {
  const meta = [p.anio, p.generos.slice(0, 3).map(genero).join(', ')].filter(Boolean).join(' / ');
  return `<li>${poster(p, 'poster-mini')}<div><div class="t">${esc(p.titulo)}</div><div class="m">${esc(meta)}</div></div>
    <div class="v">${valor}<small>${sub}</small></div></li>`;
}

function pintarRankings(vistas, valoradas) {
  $('#lista-vistas').innerHTML = vistas.map((p) => filaRanking(p, fmt(p.n), `notas, media ${dec(p.media, 1)}`)).join('');
  $('#lista-valoradas').innerHTML = valoradas.map((p) => filaRanking(p, dec(p.bayes, 2), `${fmt(p.n)} notas`)).join('');
  const tabs = $$('[role="tab"]');
  const activar = (t) => {
    tabs.forEach((x) => {
      const sel = x === t;
      x.setAttribute('aria-selected', sel); x.tabIndex = sel ? 0 : -1;
      $(`#${x.getAttribute('aria-controls')}`).hidden = !sel;
    });
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => activar(t));
    t.addEventListener('keydown', (e) => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!d) return;
      const otro = tabs[(i + d + tabs.length) % tabs.length];
      activar(otro); otro.focus();
    });
  });
}

function pintarComunidad(datos) {
  const au = datos.actividad_usuarios, ap = datos.actividad_peliculas;
  const pocas = ap[0].n + ap[1].n;
  const totalP = ap.reduce((s, x) => s + x.n, 0);
  $('#com-intro').textContent = `Pocas personas calificaron muchísimo y muchas calificaron poco. En las películas pasa lo mismo: ${dec(pocas / totalP * 100, 0)} % tienen cinco notas o menos, así que el recomendador solo propone películas con 10 notas o más.`;
  barras('g-act-usuarios', au.map((x) => x.tramo), au.map((x) => x.n));
  tablaDatos('g-act-usuarios', ['Calificaciones por persona', 'Personas'], au.map((x) => [x.tramo, fmt(x.n)]));
  barras('g-act-peliculas', ap.map((x) => x.tramo), ap.map((x) => x.n));
  tablaDatos('g-act-peliculas', ['Calificaciones recibidas', 'Películas'], ap.map((x) => [x.tramo, fmt(x.n)]));

  const max = datos.tags[0].n, min = datos.tags.at(-1).n;
  $('#nube').innerHTML = datos.tags.map((t) => {
    const tam = 1.05 + (Math.log(t.n) - Math.log(min)) / (Math.log(max) - Math.log(min) || 1) * 1.9;
    return `<li style="font-size:${tam.toFixed(2)}rem">${esc(t.tag)}<span>${t.n}</span></li>`;
  }).join('');
}

function pintarModelo(m) {
  if (!m.escalera) {
    $('#mod-intro').textContent = 'Las métricas del modelo no están disponibles. Ejecuta WRANGLER/04_modelado/scripts/00_entrenar_todo.py y recarga la página.';
    return;
  }
  const mf = m.escalera.at(-1), base = m.escalera[0];
  $('#mod-intro').textContent = `Complemento del árbol: para elegir 10 películas entre miles hace falta ordenarlas, y eso lo hace una factorización matricial que estima la nota. Aprende ${m.factores} rasgos ocultos de cada persona y de cada película. Se entrenó con ${fmt(m.n_train)} calificaciones y se evaluó con otras ${fmt(m.n_test)} que nunca vio. Se equivoca ${dec(mf.rmse, 2)} estrellas de media, frente a ${dec(base.rmse, 2)} si siempre predijera la media.`;
  const nombres = m.escalera.map((e) => e.modelo.replace('pelicula', 'película'));
  const colores = m.escalera.map((_, i) => (i === m.escalera.length - 1 ? color('--violeta') : color('--ambar')));
  barras('g-modelo', nombres, m.escalera.map((e) => e.rmse), { horizontal: true, colores, formato: (v) => dec(v, 3), formatoEje: (v) => dec(v, 1) });
  tablaDatos('g-modelo', ['Modelo', 'RMSE', 'MAE'], m.escalera.map((e, i) => [nombres[i], dec(e.rmse, 4), dec(e.mae, 4)]));

  $('#p10').innerHTML = `
    <h3>Aciertos en el top 10</h3>
    <p>De las 10 películas que el modelo pone primero para cada persona, cuántas calificó después con 4 estrellas o más. Medido en ${fmt(m.p10_usuarios)} personas.</p>
    <div class="p10-cifra">${dec(m.p10_modelo, 1)} %</div>
    <div class="p10-fila"><b>Factorización matricial: ${dec(m.p10_modelo, 1)} %</b>
      <div class="p10-barra" aria-hidden="true"><span style="width:${m.p10_modelo}%;background:${color('--violeta')}"></span></div></div>
    <div class="p10-fila"><b>Recomendar lo más popular: ${dec(m.p10_popularidad, 1)} %</b>
      <div class="p10-barra" aria-hidden="true"><span style="width:${m.p10_popularidad}%;background:${color('--ambar')}"></span></div></div>
    <dl class="ficha-modelo"><dt>Rasgos ocultos</dt><dd>${m.factores}</dd><dt>Épocas de entrenamiento</dt><dd>${m.epoca}, elegidas con validación</dd><dt>Reparto</dt><dd>80 % entrenamiento, 20 % prueba</dd></dl>`;
}

/* ── Árbol de decisión: el modelo del proyecto ────────── */
const pct = (v, d = 1) => `${dec(v * 100, d)} %`;
const veredicto = (gusta) => (gusta ? 'Me gusta' : 'No me gusta');

// La regla de una hoja, en frases: qué tiene que cumplir la persona y la película para caer ahí.
function textoRegla(r, valores) {
  const partes = [];
  if (r.usuario !== 'cualquiera') partes.push(`tasa de la persona ${r.usuario}${valores ? ` (la suya: ${dec(valores.tasa_usuario, 3)})` : ''}`);
  if (r.pelicula !== 'cualquiera') partes.push(`tasa de la película ${r.pelicula}${valores ? ` (esta: ${dec(valores.tasa_pelicula, 3)})` : ''}`);
  partes.push(...r.otras);
  return partes.join(' · ');
}
const textoHoja = (r) => `En entrenamiento cayeron ahí ${fmt(r.casos)} calificaciones y el ${dec(r.gusta_pct, 1)} % fueron «Me gusta».`;

function pintarArbol(a) {
  if (!a) return;
  $('#arbol-intro').textContent = `Predice si a una persona le gustará una película (le_gusta = 1 si la calificaría con 4 estrellas o más). Usa ${a.variables} variables: la tasa de «Me gusta» de la persona, la de la película, el año de estreno y 19 géneros. Se entrenó con ${fmt(a.n_train)} calificaciones y se probó con otras ${fmt(a.n_test)} que no vio. Una regresión logística con las mismas variables acierta el ${pct(a.logit.exactitud)}: sirve de comparación.`;
  $('#arbol-cifras').innerHTML = [
    [pct(a.test.exactitud), 'exactitud en prueba', `responder siempre «No me gusta» acierta el ${pct(a.base)}`],
    [dec(a.test.auc, 3), 'AUC en prueba', '0,5 sería azar; 1, perfecto'],
    [pct(a.train.exactitud), 'exactitud en entrenamiento', 'casi igual que en prueba: no memoriza'],
    [fmt(a.hojas), 'reglas (hojas)', `${a.profundidad} niveles · ${a.hojas_si} dicen «Me gusta» · ${a.min_hoja} casos o más cada una`],
  ].map(([v, t, n]) => `<div><dt>${t}<small>${n}</small></dt><dd>${v}</dd></div>`).join('');

  const imp = a.importancia;
  const colores = imp.map((_, i) => (i < 2 ? color('--violeta') : color('--ambar')));
  barras('g-importancia', imp.map((x) => x.variable), imp.map((x) => x.valor * 100), {
    horizontal: true, colores, formato: (v) => `${dec(v, 1)} %`, formatoEje: (v) => `${fmt(v)} %`, eje: { max: 100 } });
  tablaDatos('g-importancia', ['Variable', 'Importancia'], imp.map((x) => [x.variable, `${dec(x.valor * 100, 2)} %`]));

  const c = a.confusion, total = c.vn + c.fp + c.fn + c.vp;
  $('#mc-sub').textContent = `${fmt(c.vn + c.vp)} aciertos de ${fmt(total)}. El error que más cuesta es el falso positivo: decir «Me gusta» a una película que no gustará.`;
  const celda = (n, nombre, ok) => `<td class="${ok ? 'mc-ok' : 'mc-mal'}"><b>${fmt(n)}</b><span>${nombre} · ${dec(n / total * 100, 1)} %</span></td>`;
  $('#mc').innerHTML = `<table class="mc">
    <thead><tr><td></td><th scope="col">El árbol dice<br>No me gusta</th><th scope="col">El árbol dice<br>Me gusta</th></tr></thead>
    <tbody>
      <tr><th scope="row">En realidad<br>no le gustó</th>${celda(c.vn, 'acierto', true)}${celda(c.fp, 'falso positivo', false)}</tr>
      <tr><th scope="row">En realidad<br>le gustó</th>${celda(c.fn, 'falso negativo', false)}${celda(c.vp, 'acierto', true)}</tr>
    </tbody></table>
    <dl class="ficha-modelo"><dt>Precisión</dt><dd>${pct(a.test.precision)} de sus «Me gusta» aciertan</dd><dt>Recall</dt><dd>encuentra el ${pct(a.test.recall)} de las que gustaron</dd></dl>`;

  $('#casos').innerHTML = a.ejemplos.map((e) => `<li class="caso ${e.acierto ? 'caso-ok' : 'caso-mal'}">
    ${poster(e.ficha, 'poster-caso')}
    <div class="caso-cuerpo">
      <h4>Persona ${e.usuario} · ${esc(e.ficha.titulo)}${e.ficha.anio ? ` (${e.ficha.anio})` : ''}</h4>
      <ol class="pasos">
        <li><b>Entra:</b> tasa de «Me gusta» de la persona ${dec(e.tasa_usuario, 3)}, de la película ${dec(e.tasa_pelicula, 3)}, el año y los géneros.</li>
        <li><b>Regla ${e.regla.numero}:</b> ${esc(textoRegla(e.regla))}. ${textoHoja(e.regla)}</li>
        <li><b>Responde:</b> <span class="voto ${e.gusta ? 'voto-si' : 'voto-no'}">${veredicto(e.gusta)} · ${pct(e.prob, 0)}</span></li>
        <li><b>Nota real:</b> ${dec(e.real, 1)} ★ (${veredicto(e.real >= 4)}) — <strong>${e.acierto ? 'acertó' : 'se equivocó'}</strong></li>
      </ol>
    </div></li>`).join('');

  $('#reglas').innerHTML = `<details class="tabla"><summary>Ver las ${a.hojas} reglas del árbol (Anexo A del informe)</summary><div class="tabla-scroll tabla-reglas"><table>
    <thead><tr>${['N.º', 'Tasa de la persona', 'Tasa de la película', 'Otras condiciones', 'Casos', 'Me gusta', 'Responde'].map((t) => `<th scope="col">${t}</th>`).join('')}</tr></thead>
    <tbody>${a.reglas.map((r) => `<tr><td>${r.numero}</td><td>${r.usuario}</td><td>${r.pelicula}</td><td>${esc(r.otras.join(', '))}</td><td>${fmt(r.casos)}</td><td>${dec(r.gusta_pct, 1)} %</td><td>${veredicto(r.gusta)}</td></tr>`).join('')}</tbody>
  </table></div></details>`;
}

async function cargarPublico() {
  try {
    const d = await api('/api/publico');
    configurarChart();
    pintarCifras(d.resumen);
    pintarTira(d.ticker);
    pintarNotas(d.dist_rating);
    pintarAnios(d.por_anio);
    pintarGeneros(d.generos);
    activarSegmentado(d.generos);
    pintarDecadas(d.decadas);
    pintarRankings(d.mas_vistas, d.mejor_valoradas);
    pintarComunidad(d);
    pintarArbol(d.arbol);
    pintarModelo(d.modelo);
    $('#sel-genero').innerHTML += d.generos.map((g) => `<option value="${esc(g.genero)}">${esc(genero(g.genero))}</option>`).join('');
  } catch (e) {
    $('#cifras-intro').textContent = `No se pudieron cargar los datos: ${e.message} Comprueba que el servidor sigue en marcha y recarga la página.`;
  }
}

/* ── Sesión ───────────────────────────────────────────── */
const dlg = $('#dlg-login');
let usuariosCargados = false;

function abrirLogin() {
  $('#login-error').textContent = '';
  dlg.showModal();
  $('#in-usuario').focus();
}

function pintarCuenta(usuario) {
  const cuenta = $('#cuenta');
  if (usuario) {
    cuenta.innerHTML = `<span class="cuenta-nombre">Hola, <strong>${esc(usuario)}</strong></span>
      <button class="btn btn-secundario" type="button" id="btn-salir">Cerrar sesión</button>`;
    $('#btn-salir').addEventListener('click', cerrarSesion);
  } else {
    cuenta.innerHTML = '<button class="btn btn-primario" type="button" data-abrir-login>Iniciar sesión</button>';
  }
  $('#bloqueo').hidden = !!usuario;
  $('#privado').hidden = !usuario;
}

async function cerrarSesion() {
  await api('/api/logout', { method: 'POST' }).catch(() => {});
  pintarCuenta(null);
  $('#entradas').innerHTML = ''; $('#perfil').innerHTML = ''; $('#estado').textContent = '';
  usuariosCargados = false;
}

$('#form-login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const usuario = $('#in-usuario').value.trim(), clave = $('#in-clave').value;
  const error = $('#login-error');
  if (!usuario || !clave) {
    error.textContent = 'Escribe tu usuario y tu contraseña.';
    (!usuario ? $('#in-usuario') : $('#in-clave')).focus();
    return;
  }
  const boton = $('#btn-entrar');
  boton.disabled = true; boton.textContent = 'Entrando…';
  try {
    const r = await api('/api/login', { method: 'POST', body: JSON.stringify({ usuario, clave }) });
    dlg.close();
    $('#in-clave').value = '';
    pintarCuenta(r.usuario);
    await entrarCartelera();
  } catch (err) {
    error.textContent = err.message;
    $('#in-clave').select();
  } finally {
    boton.disabled = false; boton.textContent = 'Entrar';
  }
});
$('#btn-cancelar').addEventListener('click', () => dlg.close());
document.addEventListener('click', (e) => { if (e.target.closest('[data-abrir-login]')) abrirLogin(); });

/* ── Cartelera privada ────────────────────────────────── */
async function entrarCartelera(desplazar = true) {
  if (desplazar) $('#cartelera').scrollIntoView({ behavior: reducido ? 'auto' : 'smooth' });
  if (!usuariosCargados) {
    const lista = await api('/api/usuarios');
    $('#sel-usuario').innerHTML = lista.map((u) => `<option value="${u.id}">Persona ${u.id} (${fmt(u.ratings)} notas)</option>`).join('');
    usuariosCargados = true;
    elegirAzar();
  }
}

function elegirAzar() {
  const sel = $('#sel-usuario');
  sel.selectedIndex = Math.floor(Math.random() * sel.options.length);
  recomendar();
}

function pintarPerfil(d) {
  const p = d.perfil;
  $('#perfil').innerHTML = `
    <div>
      <h3>Persona ${d.usuario}</h3>
      <dl class="perfil-datos">
        <div><dt>notas dadas</dt><dd>${fmt(p.ratings)}</dd></div>
        <div><dt>su nota media</dt><dd>${dec(p.media, 2)}</dd></div>
        <div><dt>califica desde</dt><dd>${p.desde}</dd></div>
        <div><dt>tasa de «Me gusta» para el árbol</dt><dd>${dec(p.tasa_usuario, 3)}</dd></div>
      </dl>
    </div>
    <div>
      <h4>Géneros que más califica</h4>
      <ul class="chips">${p.generos.map((g) => `<li>${esc(genero(g.genero))} <b>${dec(g.pct, 0)} %</b></li>`).join('')}</ul>
      <h4 style="margin-top:16px">Sus favoritas</h4>
      <ul class="favoritas">${p.favoritas.map((f) => `<li>${poster(f, 'poster-fav')}<p>${esc(f.titulo)}${f.anio ? ` (${f.anio})` : ''}</p><span>${dec(f.nota, 1)} ★<span class="sr"> de 5</span></span></li>`).join('')}</ul>
    </div>`;
}

function entrada(r, i) {
  const meta = [r.anio, r.generos.slice(0, 3).map(genero).join(', ')].filter(Boolean).join(' / ');
  return `<li class="entrada imprimir" style="--i:${i}">
    <div class="entrada-talon">
      ${poster(r, 'poster-entrada')}
      <p class="entrada-sello"><b aria-hidden="true">${dec(r.prediccion, 1)}</b><small>prevista<span class="sr">: nota ${dec(r.prediccion, 1)} de 5</span></small></p>
    </div>
    <div class="entrada-cuerpo">
      <div>
        <h3>${esc(r.titulo)}</h3>
        <p class="entrada-meta">${esc(meta)}</p>
      </div>
      ${r.porque ? `<p class="entrada-porque">Porque le gustó <b>${esc(r.porque)}</b></p>` : ''}
      ${r.arbol ? `<details class="entrada-arbol">
        <summary><span class="voto ${r.arbol.gusta ? 'voto-si' : 'voto-no'}">Árbol: ${veredicto(r.arbol.gusta)} · ${pct(r.arbol.prob, 0)}</span> <span class="entrada-regla">regla ${r.arbol.regla.numero}</span></summary>
        <p>${esc(textoRegla(r.arbol.regla, r.arbol))}. ${textoHoja(r.arbol.regla)}</p>
      </details>` : '<p class="entrada-porque">El árbol no responde: la película no tiene año de estreno.</p>'}
      <div class="entrada-pie">
        <span>${fmt(r.n)} notas, media ${dec(r.media, 1)}</span>
        ${r.imdb ? `<a href="${esc(r.imdb)}" target="_blank" rel="noopener noreferrer">Ver en IMDb<span class="sr"> (se abre en otra pestaña)</span></a>` : ''}
      </div>
    </div>
  </li>`;
}

let peticion = 0;
async function recomendar() {
  const uid = $('#sel-usuario').value;
  const gen = $('#sel-genero').value;
  if (!uid) return;
  const yo = ++peticion; // descarta respuestas de peticiones anteriores
  const estado = $('#estado');
  estado.classList.remove('error');
  estado.textContent = 'Buscando películas…';
  $('#entradas').setAttribute('aria-busy', 'true');
  $('#entradas').innerHTML = Array.from({ length: 6 }, () => '<li class="entrada esqueleto"><div></div><div></div></li>').join('');
  try {
    const d = await api(`/api/recomendar/${uid}${gen ? `?genero=${encodeURIComponent(gen)}` : ''}`);
    if (yo !== peticion) return;
    pintarPerfil(d);
    const recs = d.recomendaciones;
    $('#entradas').innerHTML = recs.map(entrada).join('');
    const aprobadas = recs.filter((r) => r.arbol?.gusta).length;
    estado.textContent = recs.length
      ? `${recs.length} películas que la persona ${uid} todavía no ha calificado${gen ? `, solo de ${genero(gen).toLowerCase()}` : ''}, ordenadas por la nota que estima el recomendador. El árbol de decisión predice «Me gusta» en ${aprobadas} de ${recs.length}; abre cada veredicto para ver la regla que aplica.${aprobadas ? '' : ` Esta persona da «Me gusta» a pocas películas (tasa ${dec(d.perfil.tasa_usuario, 3)}) y esa es la variable que más pesa en el árbol: por eso no apuesta por ninguna, aunque el recomendador las ponga primero.`}`
      : `No quedan películas de ${genero(gen).toLowerCase()} con 10 notas o más que esta persona no haya calificado. Elige otro género.`;
  } catch (e) {
    if (yo !== peticion) return;
    $('#entradas').innerHTML = '';
    estado.classList.add('error');
    if (e.status === 401) { pintarCuenta(null); estado.textContent = 'Tu sesión terminó. Inicia sesión de nuevo.'; return; }
    estado.textContent = `No se pudieron calcular las recomendaciones: ${e.message}`;
  } finally {
    if (yo === peticion) $('#entradas').removeAttribute('aria-busy');
  }
}

$('#sel-usuario').addEventListener('change', recomendar);
$('#sel-genero').addEventListener('change', recomendar);
$('#btn-azar').addEventListener('click', elegirAzar);

/* ── Arranque ─────────────────────────────────────────── */
cargarPublico();
api('/api/sesion').then((s) => {
  pintarCuenta(s.usuario);
  if (s.usuario) entrarCartelera(false).catch(() => {});
}).catch(() => {});
