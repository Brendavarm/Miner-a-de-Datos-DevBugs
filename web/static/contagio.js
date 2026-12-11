import {CIUDADES, SIN_VER, LA_VIO, crear} from './contagio-modelo.js';

const $ = id => document.getElementById(id);
const n0 = new Intl.NumberFormat('es-BO');
const n1 = new Intl.NumberFormat('es-BO', {minimumFractionDigits: 1, maximumFractionDigits: 1});
const estilo = getComputedStyle(document.documentElement);
const COLOR = ['--c0', '--c1', '--c2'].map(v => estilo.getPropertyValue(v).trim());
const ANILLO = estilo.getPropertyValue('--sin-ver').trim();
const MS_POR_DIA = 220, SIGUIENTE_EN = 6000;
const PRIMERA = 2571;  // The Matrix
const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const solo = new URLSearchParams(location.search).has('auto');  // /simulador?auto: encadena películas sin tocar nada

// Las notas se agrupan en medias estrellas, como las de MovieLens
const medio = nota => Math.min(5, Math.max(.5, Math.round(nota * 2) / 2));
const clase = nota => medio(nota) < 3 ? 0 : medio(nota) < 4 ? 1 : 2;
const ESTRELLAS = Array.from({length: 10}, (_, i) => .5 + i / 2);

let sugeridas = [], peli = null, sim = null, tierra = [], semilla = 42, reloj = null, siguiente = null, vuelos = [], cuadro = 0, pedido = 0;

function nodo(etiqueta, texto, clase) {
  const e = document.createElement(etiqueta);
  if (texto !== undefined) e.textContent = texto;
  if (clase) e.className = clase;
  return e;
}

// ── mapa ────────────────────────────────────────────────────
const fx = lon => (lon + 180) / 360, fy = lat => (80 - lat) / 138;
function lienzo(canvas) {
  const {width, height} = canvas.getBoundingClientRect(), r = window.devicePixelRatio || 1;
  const W = Math.max(1, Math.round(width * r)), H = Math.max(1, Math.round(height * r));
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(r, 0, 0, r, 0, 0);
  ctx.clearRect(0, 0, width, height);
  return {ctx, width, height};
}
function dibujarTierra() {
  const {ctx, width, height} = lienzo($('mapa-base'));
  ctx.fillStyle = '#2c2346';
  ctx.strokeStyle = '#4a3d6b';
  ctx.lineWidth = .6;
  for (const poligono of tierra) {
    ctx.beginPath();
    for (const anillo of poligono) {
      anillo.forEach(([lon, lat], i) => ctx[i ? 'lineTo' : 'moveTo'](fx(lon) * width, fy(lat) * height));
      ctx.closePath();
    }
    ctx.fill('evenodd');
    ctx.stroke();
  }
}
// las personas de cada ciudad, en espiral alrededor de su punto
const escala = ancho => Math.max(.42, Math.min(1.25, ancho / 1000));
const espiral = k => ({r: 2.6 * Math.sqrt(k + .5), a: k * 2.399963});
function dibujarBots(ahora = performance.now()) {
  const {ctx, width, height} = lienzo($('mapa-bots'));
  const e = escala(width);
  const centro = c => [fx(CIUDADES[c].lon) * width, fy(CIUDADES[c].lat) * height];
  vuelos = vuelos.filter(v => ahora - v.t < 1100);
  for (const v of vuelos) {
    const [x1, y1] = centro(v.de), [x2, y2] = centro(v.a);
    const p = Math.min(1, (ahora - v.t) / 700), fin = Math.max(0, (ahora - v.t - 700) / 400);
    const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2 - Math.hypot(x2 - x1, y2 - y1) * .28;
    ctx.beginPath();
    for (let s = 0; s <= 24; s++) {
      const t = p * s / 24;
      ctx.lineTo((1 - t) ** 2 * x1 + 2 * (1 - t) * t * cx + t * t * x2, (1 - t) ** 2 * y1 + 2 * (1 - t) * t * cy + t * t * y2);
    }
    ctx.strokeStyle = COLOR[2];
    ctx.globalAlpha = .7 * (1 - fin);
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (!sim) return;
  const sitio = (c, k) => { const [x, y] = centro(c), {r, a} = espiral(k); return [x + r * e * Math.cos(a), y + r * e * Math.sin(a)]; };
  // quien aún no la ve: un anillo; quien la vio: un punto lleno del color de su nota
  ctx.strokeStyle = ANILLO;
  ctx.lineWidth = 1;
  ctx.beginPath();
  sim.vecinos.forEach((bots, c) => bots.forEach((bot, k) => {
    if (sim.estado[bot] !== SIN_VER) return;
    const [x, y] = sitio(c, k);
    ctx.moveTo(x + 1.6 * e, y);
    ctx.arc(x, y, 1.6 * e, 0, Math.PI * 2);
  }));
  ctx.stroke();
  for (const k0 of [0, 1, 2]) {
    ctx.fillStyle = COLOR[k0];
    ctx.beginPath();
    sim.vecinos.forEach((bots, c) => bots.forEach((bot, k) => {
      if (sim.estado[bot] !== LA_VIO || clase(sim.notas[bot]) !== k0) return;
      const [x, y] = sitio(c, k);
      ctx.moveTo(x + 2.2 * e, y);
      ctx.arc(x, y, 2.2 * e, 0, Math.PI * 2);
    }));
    ctx.fill();
  }
  cuadro = vuelos.length && !document.hidden ? requestAnimationFrame(dibujarBots) : 0;
}
function pintarBots() {
  if (cuadro) cancelAnimationFrame(cuadro);
  dibujarBots();
}
const etiquetas = CIUDADES.map(ciudad => {
  const s = nodo('span', ciudad.nombre, 'ciudad');
  s.style.setProperty('--x', `${100 * fx(ciudad.lon)}%`);
  s.style.setProperty('--y', `${100 * fy(ciudad.lat)}%`);
  $('ciudades').append(s);
  return s;
});
function colocarEtiquetas() {
  const ancho = $('mapa').clientWidth, e = escala(ancho);
  const hueco = espiral(25).r * e + 3;
  const sitio = {der: [`${hueco}px`, '-50%'], izq: [`calc(-100% - ${hueco}px)`, '-50%'], arr: ['-50%', `calc(-100% - ${hueco}px)`], aba: ['-50%', `${hueco}px`]};
  CIUDADES.forEach((ciudad, c) => {
    const x = fx(ciudad.lon) * ancho, largo = etiquetas[c].offsetWidth + hueco;
    const lado = ciudad.lado === 'izq' && x < largo ? 'der' : ciudad.lado === 'der' && ancho - x < largo ? 'izq' : ciudad.lado;  // que quepa
    const [dx, dy] = sitio[lado];
    etiquetas[c].style.setProperty('--dx', dx);
    etiquetas[c].style.setProperty('--dy', dy);
  });
}

// ── histograma de la nota estimada ──────────────────────────
const barras = ESTRELLAS.map(v => {
  const b = nodo('div', undefined, `barra c${clase(v)}`), total = nodo('i'), visto = nodo('i');
  total.append(visto);
  b.append(total);
  $('histo').append(b);
  return {b, total, visto};
});
function pintarHisto() {
  const total = ESTRELLAS.map(() => 0), visto = ESTRELLAS.map(() => 0);
  peli.notas.forEach((nota, i) => {
    const k = medio(nota) * 2 - 1;
    total[k]++;
    if (sim.estado[i] === LA_VIO) visto[k]++;
  });
  const alto = Math.max(...total);
  barras.forEach(({b, total: t, visto: v}, k) => {
    t.style.height = `${100 * total[k] / alto}%`;
    v.style.height = total[k] ? `${100 * visto[k] / total[k]}%` : '0';
    b.title = `${n1.format(ESTRELLAS[k])}★: ${n0.format(total[k])} personas · ya la vieron ${n0.format(visto[k])}`;
  });
  $('histo').setAttribute('aria-label', 'Personas por nota estimada: ' +
    ESTRELLAS.map((v, k) => `${n1.format(v)} estrellas, ${total[k]}`).join('; ') + '.');
}

// ── panel y marcha ──────────────────────────────────────────
function panel() {
  $('dia').textContent = `Día ${sim.dia}`;
  $('jugar').disabled = false;
  $('jugar').textContent = reloj ? 'Ⅱ Pausar' : sim.fin ? '↻ Otra vez' : sim.dia ? '▶ Seguir' : '▶ Estrenar';
  $('vistas').replaceChildren(n0.format(sim.vistas), nodo('small', ` de ${sim.N}`));
  $('hablan').textContent = n0.format(sim.hablan);
}
function pintar() {
  panel();
  pintarBots();
  pintarHisto();
}
function parar() { clearInterval(reloj); reloj = null; }
function avanzar() {
  const nuevos = sim.paso();
  if (!quieto) {
    const t = performance.now();
    vuelos.push(...nuevos.slice(0, 6).map(v => ({...v, t})));
  }
  if (sim.fin) terminar();
  pintar();
}
function andar() {
  if (sim.fin) return;
  parar();
  reloj = setInterval(avanzar, MS_POR_DIA);
  panel();
}
function terminar() {
  parar();
  const gusto = peli.notas.filter((nota, i) => sim.estado[i] === LA_VIO && nota >= 4).length;
  const parte = Math.round(100 * sim.vistas / sim.N);
  $('final').textContent = sim.vistas <= 12
    ? `No despegó: casi nadie le pondría buena nota, así que nadie la recomendó. Se apagó en ${sim.dia} días.`
    : `En ${sim.dia} días la vieron ${n0.format(sim.vistas)} de ${sim.N} personas (${parte} %). A ${n0.format(gusto)} de ellas les gustaría (4★ o más).`;
  $('final').hidden = false;
  if (solo) siguiente = setTimeout(() => elegir(sugeridas[(sugeridas.findIndex(s => s.id === peli.id) + 1) % sugeridas.length].id, true), SIGUIENTE_EN);
}
function preparar(empezar = false) {
  parar();
  clearTimeout(siguiente);
  vuelos = [];
  $('final').hidden = true;
  const origen = sugeridas.find(s => s.id === peli.id)?.origen ?? CIUDADES[0].id;
  sim = crear({notas: peli.notas, actividad: peli.actividad, semilla, origen});
  pintar();
  if (empezar) andar();
}
async function elegir(id, empezar = false) {
  parar();
  clearTimeout(siguiente);
  $('mensaje').textContent = '';
  const turno = ++pedido;
  let d;
  try {
    const r = await fetch(`/api/simulador/${id}`);
    d = await r.json();
    if (!r.ok) throw new Error(d.error);
  } catch (e) {
    if (turno === pedido) $('mensaje').textContent = e.message || 'No se pudo cargar la película.';
    return;
  }
  if (turno !== pedido) return;  // ya se eligió otra
  peli = d;
  const nombre = peli.anio ? `${peli.titulo} (${peli.anio})` : peli.titulo;
  $('titulo').textContent = nombre;
  $('media').textContent = `${n1.format(peli.notas.reduce((a, b) => a + b, 0) / peli.notas.length)}★`;
  $('poster').hidden = !peli.poster;
  if (peli.poster) { $('poster').src = peli.poster; $('poster').alt = `Póster de ${nombre}`; }
  preparar(empezar);
}

// ── controles ───────────────────────────────────────────────
const halladas = new Map();
let espera = null;
function opciones() {
  $('opciones').replaceChildren(...[...halladas.keys()].map(t => { const o = nodo('option'); o.value = t; return o; }));
}
async function buscar(texto) {
  const r = await fetch(`/api/ensayo/peliculas?filtro=candidatas&q=${encodeURIComponent(texto.replace(/\s*\(\d{4}\)\s*$/, ''))}`);
  const {filas = []} = await r.json();
  halladas.clear();
  for (const f of filas) halladas.set(f.anio ? `${f.titulo} (${f.anio})` : f.titulo, f.id);
  opciones();
}
async function elegirTexto() {
  const texto = $('pelicula').value.trim();
  if (!texto) return;
  clearTimeout(espera);
  if (!halladas.has(texto)) await buscar(texto).catch(() => {});
  const id = halladas.get(texto) ?? [...halladas.values()][0];
  if (id === undefined) { $('mensaje').textContent = `No encontré «${texto}» entre las películas con 10 calificaciones o más.`; return; }
  $('pelicula').value = '';
  $('pelicula').blur();
  elegir(id);
}
$('pelicula').addEventListener('input', ev => {
  const texto = $('pelicula').value.trim();
  if (halladas.has(texto)) {  // eligió una opción de la lista: se carga sin más clics
    if (ev.inputType !== 'insertText') elegirTexto();
    return;
  }
  clearTimeout(espera);
  if (texto.length > 1) espera = setTimeout(() => buscar(texto).catch(() => {}), 250);
});
$('buscar').addEventListener('submit', ev => { ev.preventDefault(); elegirTexto(); });
$('jugar').addEventListener('click', () => {
  if (reloj) { parar(); panel(); } else if (sim.fin) { semilla++; preparar(true); } else andar();
});
window.addEventListener('resize', () => { dibujarTierra(); colocarEtiquetas(); if (sim) pintarBots(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && sim) pintarBots(); });

colocarEtiquetas();
fetch('/static/contagio-mapa.json').then(r => r.json()).then(d => { tierra = d; dibujarTierra(); }).catch(() => {});
sugeridas = await (await fetch('/static/contagio-taquilla.json')).json();
for (const s of sugeridas) halladas.set(s.nombre, s.id);  // sugerencias de la lista antes de escribir nada
opciones();
await elegir(PRIMERA, solo);
