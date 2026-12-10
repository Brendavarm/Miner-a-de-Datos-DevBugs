import {sedes, dias, indiceEstreno, productos, fechasDe, comparar, agregar} from './estrenos-modelo.js';

const $ = id => document.getElementById(id);
const n = new Intl.NumberFormat('es-BO');
const corta = new Intl.DateTimeFormat('es-BO', {day:'numeric', month:'short', timeZone:'UTC'});
const larga = new Intl.DateTimeFormat('es-BO', {day:'numeric', month:'long', year:'numeric', timeZone:'UTC'});
const pasos = {preventa: 'Preventa', estreno: 'Estreno', cartelera: 'En cartelera'};
const DAY_LIMIT = dias.length - 1;
const colores = {menta:'#8de0c3', gris:'#baa9d6', linea:'#45385e', texto:'#c1b6d1'};
const p100 = (valor, aforo) => aforo ? Math.round(valor / aforo * 100) : 0;
let plan = {producto:'entradas', objetivo:'lapaz', intensidad:.30};
let estreno = '2026-12-18', indice = 0, velocidad = 1, reloj = null, seleccion = 'todas', tierra = [];
let fechas = fechasDe(estreno), series = comparar(estreno, plan);

function cambiarIndice(nuevo) {
  indice = Math.max(0, Math.min(DAY_LIMIT, nuevo));
  if (indice === DAY_LIMIT) parar();
  dibujar();
}
function parar() { clearInterval(reloj); reloj = null; }
function arrancar() {
  reloj = setInterval(() => cambiarIndice(indice + 1), 1120 / velocidad);
  dibujar();
}

function elegir(sede) {
  seleccion = sede;
  dibujar();
}

const marcadores = new Map();
const botones = new Map();
const longitudX = lon => (lon + 180) / 360;
const latitudY = lat => (85 - lat) / 145;
for (const sede of sedes) {
  const marcador = document.createElement('button');
  const punto = document.createElement('span');
  const nombre = document.createElement('span');
  marcador.className = 'marca-sede';
  marcador.dataset.sede = sede.id;
  marcador.dataset.lado = sede.lado ?? 'der';
  marcador.style.setProperty('--x', longitudX(sede.lon) * 100 + '%');
  marcador.style.setProperty('--y', latitudY(sede.lat) * 100 + '%');
  punto.className = 'punto';
  punto.setAttribute('aria-hidden', 'true');
  nombre.className = 'nombre-sede';
  nombre.textContent = sede.nombre;
  marcador.append(punto, nombre);
  marcador.addEventListener('click', () => elegir(sede.id));
  $('marcadores').append(marcador);
  marcadores.set(sede.id, marcador);

  const boton = document.createElement('button');
  boton.textContent = sede.nombre;
  boton.addEventListener('click', () => elegir(sede.id));
  $('lista-sedes').append(boton);
  botones.set(sede.id, boton);
  if (sede.id !== 'lapaz') $('objetivo').add(new Option(sede.nombre, sede.id));
}
$('todas').addEventListener('click', () => elegir('todas'));
$('dia').addEventListener('input', e => { parar(); cambiarIndice(Number(e.target.value)); });
$('siguiente').addEventListener('click', () => { parar(); cambiarIndice(indice + 1); });
$('reproducir').addEventListener('click', () => {
  if (reloj !== null) { parar(); dibujar(); return; }
  if (indice === DAY_LIMIT) indice = 0;
  arrancar();
});
$('reiniciar').addEventListener('click', () => { parar(); cambiarIndice(0); });
for (const v of [1, 2]) {
  $('velocidad-' + v).addEventListener('click', () => {
    const corriendo = reloj !== null;
    parar();
    velocidad = v;
    if (corriendo) arrancar();
    else dibujar();
  });
}
for (const boton of document.querySelectorAll('[data-dia]')) {
  const destino = dias.indexOf(Number(boton.dataset.dia));
  boton.style.setProperty('--hito', 100 * destino / DAY_LIMIT + '%');
  boton.addEventListener('click', () => { parar(); cambiarIndice(destino); });
}
$('intensidad').addEventListener('input', e => { $('nivel').value = e.target.value + ' %'; });
$('plan').addEventListener('submit', e => {
  e.preventDefault();
  if (!$('estreno').checkValidity()) return;
  plan = {producto:$('producto').value, objetivo:$('objetivo').value, intensidad:Number($('intensidad').value) / 100};
  estreno = $('estreno').value;
  fechas = fechasDe(estreno);
  series = comparar(estreno, plan);
  seleccion = plan.objetivo;
  actualizarPlan();
  parar();
  cambiarIndice(0);
});
function actualizarPlan() {
  const destino = plan.objetivo === 'todas' ? 'Todas las sedes' : sedes.find(s => s.id === plan.objetivo).nombre;
  $('plan-activo').textContent = `Activa: ${productos[plan.producto]} · ${destino} · ${p100(plan.intensidad, 1)} %.`;
}
function lienzo(canvas) {
  const {width, height} = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  const ctx = canvas.getContext('2d');
  ctx.scale(ratio, ratio);
  return {ctx, width, height};
}
function trazarMapa() {
  const {ctx, width, height} = lienzo($('mapa-base'));
  const degradado = ctx.createRadialGradient(width*.45,height*.44,0,width*.45,height*.44,width*.56);
  degradado.addColorStop(0,'#2b2146');
  degradado.addColorStop(1,'#17132b');
  ctx.fillStyle = degradado;
  ctx.fillRect(0,0,width,height);
  const x = lon => longitudX(lon)*width;
  const y = lat => latitudY(lat)*height;
  ctx.strokeStyle = '#76659140';
  ctx.setLineDash([3,5]);
  for (let lon=-150;lon<=150;lon+=30) {
    ctx.beginPath();ctx.moveTo(x(lon),0);ctx.lineTo(x(lon),height);ctx.stroke();
  }
  for (let lat=-40;lat<=80;lat+=20) {
    ctx.beginPath();ctx.moveTo(0,y(lat));ctx.lineTo(width,y(lat));ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.fillStyle = '#4e406f';
  ctx.strokeStyle = '#8470a3';
  ctx.lineWidth = .7;
  for (const poligono of tierra) {
    ctx.beginPath();
    for (const anillo of poligono) {
      anillo.forEach(([lon,lat],i) => i ? ctx.lineTo(x(lon),y(lat)) : ctx.moveTo(x(lon),y(lat)));
      ctx.closePath();
    }
    ctx.fill('evenodd');
    ctx.stroke();
  }
}
function graficar(canvas, base, campana, campo) {
  const {ctx,width,height} = lienzo(canvas);
  const izq=42, der=width-12, arriba=12, abajo=height-27;
  const max = Math.max(20, Math.ceil(Math.max(base.at(-1)[campo],campana.at(-1)[campo])/4/10)*40);
  const x = i => izq + (der-izq)*i/DAY_LIMIT;
  const y = valor => abajo - (abajo-arriba)*valor/max;
  ctx.font = '11px system-ui';
  ctx.textAlign = 'right';
  for (let i=0;i<=4;i++) {
    const valor = max*i/4;
    ctx.fillStyle=colores.texto;ctx.fillText(n.format(valor),izq-5,y(valor)+3);
    ctx.beginPath();ctx.moveTo(izq,y(valor));ctx.lineTo(der,y(valor));ctx.strokeStyle=colores.linea;ctx.stroke();
  }
  ctx.textAlign='center';
  for (const i of [0, indiceEstreno, DAY_LIMIT]) {
    ctx.textAlign = i === DAY_LIMIT ? 'right' : 'center';
    ctx.fillText(corta.format(fechas[i]), x(i), height - 6);
  }
  ctx.beginPath();ctx.moveTo(x(indice),arriba);ctx.lineTo(x(indice),abajo);
  ctx.setLineDash([3,4]);ctx.strokeStyle='#ffc85780';ctx.stroke();ctx.setLineDash([]);
  for (const [registros,color] of [[base,colores.gris],[campana,colores.menta]]) {
    ctx.beginPath();
    registros.slice(0,indice+1).forEach((datos,i) => i ? ctx.lineTo(x(i),y(datos[campo])) : ctx.moveTo(x(i),y(datos[campo])));
    ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke();
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(x(indice),y(registros[indice][campo]),3.2,0,Math.PI*2);ctx.fill();
  }
}
function pintarEventos(elegidas) {
  const registros = [{i:0,texto:'Inicio de la preventa y de la comparación.'}];
  if (indice >= indiceEstreno) registros.push({i:indiceEstreno,texto:'Estreno: se liberan los asientos que quedaron disponibles.'});
  for (const sede of elegidas) {
    const ocupacion = sede.campana.findIndex(fila => fila.ocupadasEstreno / sede.aforo >= .85);
    const stock = sede.campana.findIndex(fila => fila.stockRestante === 0);
    if (ocupacion >= 0 && ocupacion <= indice) registros.push({i:ocupacion,texto:`${sede.nombre} alcanza al menos 85 % del estreno.`});
    if (stock >= 0 && stock <= indice) registros.push({i:stock,texto:`${sede.nombre} agota su inventario de combos.`});
  }
  if (indice === DAY_LIMIT) registros.push({i:indice,texto:'Cierre del escenario. Compara las dos curvas.'});
  $('eventos').replaceChildren(...registros.sort((a,b)=>b.i-a.i).slice(0,5).map(item => {
    const li=document.createElement('li');
    const t=document.createElement('time');
    t.dateTime=fechas[item.i].toISOString().slice(0,10);
    t.textContent=corta.format(fechas[item.i]);
    li.append(t,document.createTextNode(item.texto));
    return li;
  }));
}
function metrica(id, actual, base, unidad='') {
  $(id).textContent=n.format(actual)+unidad;
  const diferencia = actual-base;
  const sufijo = unidad ? ' pp' : '';
  const delta = (diferencia>0?'+':'')+n.format(diferencia)+sufijo;
  $(id+'-base').textContent=`Base ${n.format(base)}${unidad} · ${delta}`;
  $(id+'-base').dataset.mejora=diferencia>0;
}
function pintarTabla(base,campana) {
  $('tabla-caption').textContent='Acumulado hasta la fecha elegida';
  $('tabla-fechas').replaceChildren(...base.slice(0,indice+1).map((fila,i)=>{
    const tr=document.createElement('tr');
    for (const valor of [larga.format(fechas[i]),n.format(fila.entradas),n.format(campana[i].entradas),
      n.format(fila.combos),n.format(campana[i].combos)]) {
      const td=document.createElement('td');
      td.textContent=valor;
      tr.append(td);
    }
    return tr;
  }));
}
function dibujar() {
  const dia=dias[indice];
  const fase=dia<0 ? pasos.preventa : dia===0 ? pasos.estreno : pasos.cartelera;
  const avance=dia===0?'Día del estreno':dia<0?`Día ${dia} · respecto al estreno`:`Día +${dia} · respecto al estreno`;
  $('fase').textContent=fase;
  $('fecha-actual').textContent=corta.format(fechas[indice]);
  $('distancia').textContent=avance;
  $('dia').value=indice;
  $('dia').setAttribute('aria-valuetext', larga.format(fechas[indice])+', '+fase);
  $('mapa').dataset.enMarcha=reloj!==null;
  $('reproducir').textContent=reloj!==null?'Ⅱ Pausar':indice===DAY_LIMIT?'↻ Repetir':'▶ Avanzar';
  $('siguiente').disabled=indice===DAY_LIMIT;
  for (const v of [1,2]) $('velocidad-'+v).setAttribute('aria-pressed',velocidad===v);
  $('todas').setAttribute('aria-pressed',seleccion==='todas');

  for (const sede of series) {
    const fila=sede.campana[indice];
    const rol=marcadores.get(sede.id);
    const activa=sede.id===seleccion;
    rol.style.setProperty('--diametro', Math.min(34, 10 + Math.sqrt(fila.entradas)*.78)+'px');
    rol.dataset.llena=fila.ocupadasEstreno / sede.aforo >= .85;
    rol.setAttribute('aria-pressed',activa);
    rol.setAttribute('aria-label',`${sede.nombre}: ${n.format(fila.entradas)} entradas acumuladas`);
    botones.get(sede.id).setAttribute('aria-pressed',activa);
  }

  const elegidas=seleccion==='todas' ? series : series.filter(sede=>sede.id===seleccion);
  const aforo=elegidas.reduce((s,sede)=>s+sede.aforo,0);
  const base=agregar(elegidas,'base');
  const campana=agregar(elegidas,'campana');
  $('alcance').textContent=seleccion==='todas'?'Comparación global':`Comparación · ${elegidas[0].nombre}`;
  $('corte').textContent='Hasta el '+larga.format(fechas[indice]);
  metrica('entradas',campana[indice].entradas,base[indice].entradas);
  metrica('combos',campana[indice].combos,base[indice].combos);
  metrica('ocupacion',p100(campana[indice].ocupadasEstreno,aforo),p100(base[indice].ocupadasEstreno,aforo),'%');
  graficar($('grafico-entradas'),base,campana,'entradas');
  graficar($('grafico-combos'),base,campana,'combos');
  pintarTabla(base,campana);
  pintarEventos(elegidas);
}

const respuesta=fetch('/static/estrenos-mapa.json').then(r=> {
  if (!r.ok) throw new Error('Mapa no disponible');
  return r.json();
});
respuesta.then(datos=>{tierra=datos;trazarMapa();}).catch(()=>{$('mapa-error').hidden=false;});
window.addEventListener('resize',()=>{trazarMapa();dibujar();});
actualizarPlan();
trazarMapa();
dibujar();
