import {CIUDADES, REGLAS, SIN_VER, RECOMIENDA, NO_GUSTO, YA_NO_HABLA, crear} from './contagio-modelo.js';

const $ = id => document.getElementById(id);
const n0 = new Intl.NumberFormat('es-BO');
const n1 = new Intl.NumberFormat('es-BO', {maximumFractionDigits: 1});
const n2 = new Intl.NumberFormat('es-BO', {minimumFractionDigits: 1, maximumFractionDigits: 1});
const pc = v => `${n1.format(100 * v)} %`;
const estilo = getComputedStyle(document.documentElement);
const COLOR = ['--e0', '--e1', '--e2', '--e3'].map(v => estilo.getPropertyValue(v).trim());
const MS_POR_DIA = 600, SIGUIENTE_EN = 8;
const PRIMERA = 2571;
const PAISES = {US: 'EE. UU. y Canadá', MX: 'México', CO: 'Colombia', BO: 'Bolivia', BR: 'Brasil', AR: 'Argentina',
  GB: 'R. Unido e Irlanda', FR: 'Francia', ES: 'España', DE: 'Alemania', IT: 'Italia', SE: 'Suecia', TR: 'Turquía', RU: 'Rusia',
  EG: 'Egipto', NG: 'Nigeria', ZA: 'Sudáfrica', IN: 'India', TH: 'Tailandia', CN: 'China', KR: 'Corea del Sur',
  JP: 'Japón', AU: 'Australia'};
const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let perfiles = null, taquilla = [], peli = null, sim = null, tierra = [];
let semilla = 42, velocidad = 1, reloj = null, cuenta = null, eventos = [], vuelos = [], cuadro = 0, maximoAvisado = 0, pedido = 0, llegadas = 1;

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
  ctx.fillStyle = '#3a2e58';
  ctx.strokeStyle = '#6a5a8c';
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
// los bots de cada ciudad, en espiral alrededor de su punto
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
    ctx.strokeStyle = COLOR[RECOMIENDA];
    ctx.globalAlpha = .8 * (1 - fin);
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (sim) {
    // primero los que no la vieron, encima los que hablan de ella
    for (const capa of [SIN_VER, YA_NO_HABLA, NO_GUSTO, RECOMIENDA]) {
      ctx.fillStyle = COLOR[capa];
      ctx.shadowColor = COLOR[RECOMIENDA];
      ctx.shadowBlur = capa === RECOMIENDA ? 6 : 0;
      ctx.beginPath();
      sim.vecinos.forEach((bots, c) => {
        const [x, y] = centro(c);
        bots.forEach((bot, k) => {
          if (sim.estado[bot] !== capa) return;
          const {r, a} = espiral(k), px = x + r * e * Math.cos(a), py = y + r * e * Math.sin(a);
          const radio = (capa === SIN_VER ? 1.5 : 2) * e;
          ctx.moveTo(px + radio, py);
          ctx.arc(px, py, radio, 0, Math.PI * 2);
        });
      });
      ctx.fill();
    }
    ctx.shadowBlur = 0;
  }
  cuadro = vuelos.length && !document.hidden ? requestAnimationFrame(dibujarBots) : 0;
}
function pintarBots() {
  if (cuadro) cancelAnimationFrame(cuadro);
  dibujarBots();
}
const etiquetas = CIUDADES.map((ciudad, c) => {
  const b = nodo('button', undefined, 'ciudad');
  b.style.setProperty('--x', `${100 * fx(ciudad.lon)}%`);
  b.style.setProperty('--y', `${100 * fy(ciudad.lat)}%`);
  b.append(ciudad.nombre);
  b.addEventListener('click', () => promocionar(c));
  $('ciudades').append(b);
  return b;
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
// también se puede pulsar sobre los puntos de una ciudad
$('mapa').addEventListener('click', ev => {
  if (ev.target.closest('button')) return;
  const {left, top, width, height} = $('mapa').getBoundingClientRect();
  const lejos = c => Math.hypot(fx(CIUDADES[c].lon) * width - ev.clientX + left, fy(CIUDADES[c].lat) * height - ev.clientY + top);
  const c = CIUDADES.map((_, i) => i).sort((a, b) => lejos(a) - lejos(b))[0];
  if (lejos(c) < 20) promocionar(c);
});

// ── gráficas ────────────────────────────────────────────────
function escalon(v) {  // separación entre líneas para que quepan como mucho cinco
  const base = 10 ** Math.floor(Math.log10(v / 5));
  return [1, 2, 5, 10].map(m => m * base).find(m => 5 * m >= v);
}
let marco = null;
function graficar(sobre = null) {
  const {ctx, width, height} = lienzo($('g-interes'));
  const h = sim?.historia ?? [];
  const alto = Math.max(.02, sim?.maximo ?? 0), salto = escalon(alto), lineas = Math.ceil(alto / salto), max = lineas * salto;
  const dias = Math.max(30, Math.ceil(h.length / 30) * 30);
  const izq = 40, der = width - 12, arriba = 8, abajo = height - 22;
  const x = d => izq + (der - izq) * d / dias, y = v => abajo - (abajo - arriba) * v / max;
  marco = {x, dias, izq, der};
  ctx.font = '11px "DM Sans", system-ui';
  ctx.lineWidth = 1;
  for (let i = 0; i <= lineas; i++) {
    ctx.strokeStyle = '#3d3062';
    ctx.beginPath(); ctx.moveTo(izq, y(salto * i)); ctx.lineTo(der, y(salto * i)); ctx.stroke();
    ctx.fillStyle = '#c1b6d1';
    ctx.textAlign = 'right';
    ctx.fillText(pc(salto * i), izq - 5, y(salto * i) + 4);
  }
  ctx.textAlign = 'center';
  for (let d = 0; d <= dias; d += dias / 6) ctx.fillText(d ? d : 'día 0', x(d), height - 5);
  if (sim?.maximo > 0) {  // la simulación termina cuando el interés se queda por debajo de esta línea
    const u = y(REGLAS.fin.fraccion * sim.maximo);
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = '#c1b6d1';
    ctx.beginPath(); ctx.moveTo(izq, u); ctx.lineTo(der, u); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillText(`termina por debajo del ${100 * REGLAS.fin.fraccion} % del máximo`, (izq + der) / 2, u - 5);
  }
  if (!h.length) return;
  ctx.beginPath();
  h.forEach(p => ctx.lineTo(x(p.dia), y(p.interes)));
  ctx.strokeStyle = COLOR[RECOMIENDA];
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.lineTo(x(h.at(-1).dia), abajo);
  ctx.lineTo(x(0), abajo);
  ctx.globalAlpha = .14;
  ctx.fillStyle = COLOR[RECOMIENDA];
  ctx.fill();
  ctx.globalAlpha = 1;
  const p = h[sobre ?? h.length - 1];
  ctx.beginPath();
  ctx.arc(x(p.dia), y(p.interes), 4, 0, Math.PI * 2);
  ctx.fill();
  if (sobre !== null) {
    ctx.strokeStyle = '#c1b6d180';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x(p.dia), arriba); ctx.lineTo(x(p.dia), abajo); ctx.stroke();
  }
}
$('g-interes').addEventListener('pointermove', ev => {
  if (!sim || !marco) return;
  const px = ev.clientX - $('g-interes').getBoundingClientRect().left;
  const d = Math.round((px - marco.izq) / (marco.der - marco.izq) * marco.dias);
  const p = sim.historia[Math.max(0, Math.min(sim.historia.length - 1, d))];
  graficar(p.dia);
  $('globo').hidden = false;
  $('globo').textContent = `Día ${p.dia}: interés ${pc(p.interes)}, la vieron ${n0.format(p.vistas)}`;
  const libre = $('g-interes').clientWidth - $('globo').offsetWidth;
  $('globo').style.left = `${Math.max(0, Math.min(libre, marco.x(p.dia) - $('globo').offsetWidth / 2))}px`;
});
$('g-interes').addEventListener('pointerleave', () => { $('globo').hidden = true; graficar(); });

let filasPerfil = [];
function armarPerfiles() {
  filasPerfil = perfiles.nombres.map((nombre, c) => {
    const fila = nodo('div', undefined, 'fila-perfil'), p = nodo('p'), valor = nodo('b'), riel = nodo('div', undefined, 'tramos');
    const tramos = [1, 3, 2].map(e => { const i = nodo('i', undefined, `e${e}`); riel.append(i); return [e, i]; });
    p.append(nodo('span', nombre), valor);
    fila.append(p, riel);
    $('perfiles').append(fila);
    return {valor, tramos, total: perfiles.perfil.filter(x => x === c).length};
  });
}
function cuentasPerfil() {
  const k = filasPerfil.map(() => [0, 0, 0, 0]);
  sim.estado.forEach((e, bot) => k[perfiles.perfil[bot]][e]++);
  return k;
}
function pintarPerfiles() {
  cuentasPerfil().forEach((k, c) => {
    const {valor, tramos, total} = filasPerfil[c];
    valor.textContent = `${total - k[SIN_VER]} de ${total} (${Math.round(100 * (total - k[SIN_VER]) / total)} %)`;
    for (const [e, i] of tramos) {
      i.style.width = `${100 * k[e] / total}%`;
      i.hidden = k[e] === 0;
    }
  });
}

// ── taquilla real ───────────────────────────────────────────
function pintarBoom() {
  const boom = taquilla.find(t => t.id === peli.id);
  const orden = Object.entries(boom?.paises ?? {}).sort((a, b) => b[1].boom - a[1].boom);
  const mejores = orden.slice(0, 3).map(([pais]) => pais);
  CIUDADES.forEach((ciudad, c) => etiquetas[c].classList.toggle('arrasa', mejores.includes(ciudad.pais)));
  colocarEtiquetas();
  const entradas = boom?.unidad === 'entradas';
  $('boom-unidad').textContent = !boom ? 'De esta película no hay datos por país: todas las ciudades parten igual.'
    : entradas ? 'En su estreno: entradas vendidas por cada 100 habitantes.' : 'En su estreno: dólares recaudados por habitante.';
  $('boom').replaceChildren(...orden.slice(0, 7).map(([pais, {boom: v}]) => {
    const fila = nodo('div', undefined, 'fila-boom'), barra = nodo('i');
    barra.style.width = `${100 * v / orden[0][1].boom}%`;
    fila.append(nodo('span', PAISES[pais]), barra, nodo('b', entradas ? n2.format(v) : v.toLocaleString('es-BO', {minimumFractionDigits: 2, maximumFractionDigits: 2})));
    return fila;
  }));
  $('boom-fuentes').replaceChildren();
  if (!boom) return;
  if (boom.nota) $('boom-fuentes').append(`${boom.nota} `);
  $('boom-fuentes').append('Fuentes: ');
  boom.fuentes.forEach(({t, u}, i) => {
    const a = nodo('a', t);
    a.href = u;
    $('boom-fuentes').append(i ? ', ' : '', a);
  });
  $('boom-fuentes').append('.');
}

// ── registro y panel ────────────────────────────────────────
function anotar(tipo, texto, dia = sim.dia) {
  eventos.unshift({tipo, texto, dia});
  $('eventos').replaceChildren(...eventos.slice(0, 40).map(ev => {
    const li = nodo('li');
    li.dataset.tipo = ev.tipo;
    li.append(nodo('b', `Día ${ev.dia}`), ev.texto);
    return li;
  }));
}
function contar(lista) {
  for (const ev of lista) {
    const ciudad = CIUDADES[ev.ciudad]?.nombre;
    if (ev.tipo === 'ciudad') anotar('ciudad', `Llega a ${ciudad} (${++llegadas} de ${CIUDADES.length}).`);
    if (ev.tipo === 'viral') anotar('viral', `Se vuelve viral en ${ciudad} durante ${REGLAS.viral.dias} días.`);
    if (ev.tipo === 'rivales') anotar('rivales', 'Otros estrenos empiezan a quitarle público.');
    if (ev.tipo === 'promo') anotar('promo', `${ev.quien === 'piloto' ? 'El piloto automático promociona' : 'Promocionas'} la película en ${ciudad}.`);
  }
}
function estadoTexto() {
  if (sim.fin) return 'Terminó';
  return reloj ? 'En marcha' : sim.dia ? 'En pausa' : 'Lista para empezar';
}
function panel() {
  $('dia').textContent = `Día ${sim.dia}`;
  $('estado').textContent = estadoTexto();
  $('jugar').textContent = reloj ? 'Ⅱ Pausar' : sim.fin ? '↻ Repetir' : sim.dia ? '▶ Seguir' : '▶ Empezar';
  $('jugar').disabled = false;
  $('reiniciar').disabled = sim.dia === 0;
  $('interes').textContent = pc(sim.interes);
  $('vistas').replaceChildren(n0.format(sim.vistas), nodo('small', ` de ${sim.N}`));
  $('rivales').textContent = `${Math.round(100 * sim.rivales)} %`;
  $('rivales-barra').style.width = `${100 * sim.rivales}%`;
  $('promos').textContent = '●'.repeat(sim.promos) + '○'.repeat(REGLAS.promos - sim.promos);
  $('promos').setAttribute('aria-label', `quedan ${sim.promos} de ${REGLAS.promos}`);
  $('promos-texto').textContent = sim.fin || !sim.promos ? '' : sim.piloto
    ? 'El piloto las usa cuando el interés cae. También puedes gastarlas tú: pulsa una ciudad.' : 'Pulsa una ciudad para usar una.';
  CIUDADES.forEach((ciudad, c) => {
    const parte = sim.vistasCiudad[c] / sim.vecinos[c].length;
    etiquetas[c].disabled = Boolean(sim.fin) || sim.promos === 0 || parte === 1;
    etiquetas[c].title = `${ciudad.nombre}: la vio el ${Math.round(100 * parte)} %` + (etiquetas[c].disabled ? '' : `. Pulsa para invitar a ${REGLAS.invitados}`);
  });
}
function pintar() {
  panel();
  pintarBots();
  pintarPerfiles();
  graficar();
  if ($('tabla').closest('details').open) tabla();
}
function tabla() {
  $('tabla').replaceChildren(...sim.historia.map(p => {
    const tr = nodo('tr');
    tr.append(nodo('td', p.dia), nodo('td', pc(p.interes)), nodo('td', n0.format(p.vistas)), nodo('td', `${Math.round(100 * p.rivales)} %`));
    return tr;
  }));
}
$('tabla').closest('details').addEventListener('toggle', () => { if (sim) tabla(); });

// ── marcha ──────────────────────────────────────────────────
function parar() { clearInterval(reloj); reloj = null; }
function andar() {
  if (sim.fin) return;
  parar();
  reloj = setInterval(avanzar, MS_POR_DIA / velocidad);
  panel();
}
function avanzar() {
  const {vuelos: nuevos, eventos: lista} = sim.paso();
  if (!quieto) {
    const t = performance.now();
    vuelos.push(...nuevos.slice(0, 6).map(v => ({...v, t})));
  }
  if (maximoAvisado !== sim.maximo && sim.interes <= .5 * sim.maximo) {  // una vez por cada máximo
    maximoAvisado = sim.maximo;
    anotar('caida', `El interés cayó a la mitad de su máximo, que fue del ${pc(sim.maximo)}.`);
  }
  contar(lista);
  if (sim.fin) terminar();
  pintar();
}
function promocionar(c) {
  const lista = sim?.promocionar(c);
  if (!lista) return;
  contar(lista);
  pintar();
}
const FINALES = {
  interes: ['El interés se apagó', () => `Bajó del ${100 * REGLAS.fin.fraccion} % de su máximo durante ${REGLAS.fin.dias} días seguidos.`],
  nadie: ['Nadie la recomendó', () => 'A quienes la vieron no les gustó: sin boca a boca no hay contagio.'],
  todos: ['Todos la vieron', () => 'Ya no queda nadie a quien recomendársela.'],
  tope: ['Se acabó el tiempo', () => `La simulación llegó a ${REGLAS.tope} días.`],
};
function terminar() {
  parar();
  const [titulo, motivo] = FINALES[sim.fin];
  anotar('fin', `${titulo}. Fin de la simulación.`);
  $('final-titulo').textContent = titulo;
  $('final-motivo').textContent = `Día ${sim.dia}. ${motivo()}`;
  const gusto = sim.estado.filter(e => e === RECOMIENDA || e === YA_NO_HABLA).length;
  $('final-datos').replaceChildren(...[
    ['La vieron', `${n0.format(sim.vistas)} de ${sim.N} (${Math.round(100 * sim.vistas / sim.N)} %)`],
    ['Les gustó', `${n0.format(gusto)} (${Math.round(100 * gusto / sim.vistas)} %)`],
    ['Máximo interés', sim.maximo ? `${pc(sim.maximo)} (día ${sim.diaMaximo})` : 'ninguno'],
    ['Ciudades alcanzadas', `${sim.vistasCiudad.filter(Boolean).length} de ${CIUDADES.length}`],
  ].map(([a, b]) => { const d = nodo('div'); d.append(nodo('dt', a), nodo('dd', b)); return d; }));
  $('final').hidden = false;
  $('marcha').hidden = true;
  $('final-cuenta').textContent = '';
  if ($('seguido').checked) contarSiguiente();
}
function contarSiguiente() {
  let quedan = SIGUIENTE_EN;
  const otra = taquilla[(taquilla.findIndex(t => t.id === peli.id) + 1) % taquilla.length].id;
  const decir = () => { $('final-cuenta').textContent = `Otra película en ${quedan} s`; };
  decir();
  cuenta = setInterval(() => {
    if (--quedan > 0) return decir();
    clearInterval(cuenta);
    elegir(otra, true);
  }, 1000);
}
function preparar(empezar = false) {
  parar();
  clearInterval(cuenta);
  vuelos = [];
  eventos = [];
  maximoAvisado = 0;
  llegadas = 1;
  $('final').hidden = true;
  $('marcha').hidden = false;
  const boom = taquilla.find(t => t.id === peli.id) ?? null;
  const origen = boom?.origen ?? CIUDADES[0].id;
  sim = crear({gusta: peli.gusta, actividad: peli.actividad, boom, semilla, origen, piloto: $('piloto').checked});
  anotar('estreno', `Estreno en ${CIUDADES.find(c => c.id === origen).nombre} con ${REGLAS.estreno} invitados.`);
  $('erre').textContent = `R ${n2.format(sim.r)}`;
  $('erre-texto').textContent = sim.r >= 1.05 ? 'Cada espectador convence a más de uno: se propaga.'
    : sim.r > .95 ? 'Cada espectador convence a uno: puede pasar cualquier cosa.' : 'Cada espectador convence a menos de uno: se apaga.';
  pintar();
  if (empezar) andar();
}
async function elegir(id, empezar = false) {
  parar();
  clearInterval(cuenta);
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
  if (!perfiles) {  // los grupos del árbol son los mismos para todas las películas
    perfiles = {nombres: peli.grupos, perfil: peli.grupo};
    armarPerfiles();
  }
  const gusta = peli.gusta.reduce((a, b) => a + b, 0), predichas = peli.gusta.length - peli.reales;
  $('gusto').textContent = `Le gusta al ${Math.round(100 * gusta / peli.gusta.length)} % de los bots. ${n0.format(peli.reales)} la calificaron (decide su nota real); para los otros ${n0.format(predichas)} decide el árbol de decisión, que predice «Me gusta» en ${n0.format(peli.arbol_gusta)}.`;
  $('poster').hidden = !peli.poster;
  if (peli.poster) { $('poster').src = peli.poster; $('poster').alt = `Póster de ${nombre}`; }
  for (const b of $('sugeridas').children) b.setAttribute('aria-pressed', Number(b.dataset.id) === peli.id);
  pintarBoom();
  preparar(empezar);
}

// ── controles ───────────────────────────────────────────────
const halladas = new Map();
let espera = null;
async function buscar(texto) {
  const r = await fetch(`/api/ensayo/peliculas?filtro=candidatas&q=${encodeURIComponent(texto.replace(/\s*\(\d{4}\)\s*$/, ''))}`);
  const {filas = []} = await r.json();
  halladas.clear();
  for (const f of filas) halladas.set(f.anio ? `${f.titulo} (${f.anio})` : f.titulo, f.id);
  $('opciones').replaceChildren(...[...halladas.keys()].map(t => { const o = nodo('option'); o.value = t; return o; }));
}
$('pelicula').addEventListener('input', () => {
  const texto = $('pelicula').value.trim();
  if (halladas.has(texto)) return;
  clearTimeout(espera);
  if (texto.length > 1) espera = setTimeout(() => buscar(texto).catch(() => {}), 250);
});
$('buscar').addEventListener('submit', async ev => {
  ev.preventDefault();
  const texto = $('pelicula').value.trim();
  if (!texto) return;
  clearTimeout(espera);
  if (!halladas.has(texto)) await buscar(texto).catch(() => {});
  const id = halladas.get(texto) ?? [...halladas.values()][0];
  if (id === undefined) { $('mensaje').textContent = `No encontré «${texto}» entre las películas con 10 calificaciones o más.`; return; }
  $('pelicula').value = '';
  elegir(id);
});
$('jugar').addEventListener('click', () => {
  if (reloj) { parar(); panel(); } else if (sim.fin) preparar(true); else andar();
});
$('reiniciar').addEventListener('click', () => preparar());
$('suerte').addEventListener('click', () => { semilla++; preparar(true); });
$('piloto').addEventListener('change', () => { if (sim) { sim.piloto = $('piloto').checked; panel(); } });
$('seguido').addEventListener('change', () => {
  clearInterval(cuenta);
  $('final-cuenta').textContent = '';
  if ($('seguido').checked && sim?.fin) contarSiguiente();
});
for (const b of document.querySelectorAll('.vel')) {
  b.addEventListener('click', () => {
    velocidad = Number(b.dataset.vel);
    for (const o of document.querySelectorAll('.vel')) o.setAttribute('aria-pressed', o === b);
    if (reloj) andar();
  });
}
window.addEventListener('resize', () => { dibujarTierra(); colocarEtiquetas(); if (sim) pintar(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && sim) pintarBots(); });

$('supuestos').replaceChildren(...[
  'La ciudad de cada bot: MovieLens no dice de dónde es cada usuario, así que se sortea.',
  'Entradas en EE. UU., Japón y Australia: la mayoría se estiman con la recaudación y el precio medio de la época.',
  'Donde más arrasó, convencer es hasta el doble de fácil; donde menos, menos de la mitad. Sin dato, como la media.',
  `Quien la acaba de ver conversa con ${REGLAS.contactos.toLocaleString('es-BO')} bots al día (más quien más películas calificó), y la mitad de las veces convence; cada ${REGLAS.vidaMedia} días habla la mitad.`,
  `El ${100 * REGLAS.viaje} % de las conversaciones es con otra ciudad (las líneas del mapa).`,
  `A veces se vuelve viral en una ciudad, al azar, y allí se habla más de ella durante ${REGLAS.viral.dias} días.`,
  `Cuando la ha visto el ${100 * REGLAS.rivales.desde} %, otros estrenos empiezan a quitarle público.`,
  `Hay ${REGLAS.promos} promociones de ${REGLAS.invitados} invitados. El piloto usa una cuando el interés cae a la mitad de su máximo.`,
  `Termina cuando el interés pasa ${REGLAS.fin.dias} días por debajo del ${100 * REGLAS.fin.fraccion} % de su máximo.`,
].map(t => nodo('li', t)));

const solo = new URLSearchParams(location.search).has('auto');  // /simulador?auto: se proyecta sin tocar nada
if (solo) $('seguido').checked = true;
colocarEtiquetas();
fetch('/static/contagio-mapa.json').then(r => r.json()).then(d => { tierra = d; dibujarTierra(); }).catch(() => {});
taquilla = await (await fetch('/static/contagio-taquilla.json')).json();
for (const {id, nombre} of taquilla) {
  const b = nodo('button', nombre);
  b.dataset.id = id;
  b.setAttribute('aria-pressed', 'false');
  b.addEventListener('click', () => elegir(id));
  $('sugeridas').append(b);
}
await elegir(PRIMERA, solo);
document.fonts.ready.then(() => graficar());
