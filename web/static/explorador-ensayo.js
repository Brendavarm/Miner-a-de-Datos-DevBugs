const $ = id => document.getElementById(id);
const entero = new Intl.NumberFormat('es-BO');
const estrella = new Intl.NumberFormat('es-BO', {minimumFractionDigits: 1, maximumFractionDigits: 2});
const porcentaje = new Intl.NumberFormat('es-BO', {style: 'percent', maximumFractionDigits: 2});
const cantidad = n => entero.format(n);
const nota = n => `${estrella.format(n)}★`;
const endpoint = '/api/ensayo';
const porPagina = 25;
let usuarioActivo;
let paginaUsuario = 1;
let paginaCatalogo = 1;
let filtrosCatalogo = new URLSearchParams();
let solicitudCatalogo = 0;
let solicitudUsuario = 0;

async function consultar(recurso) {
  const r = await fetch(endpoint + recurso);
  const d = await r.json();
  if (!r.ok) throw new Error(d.error || 'La consulta no está disponible.');
  return d;
}

function titulo(fila) {
  return fila.anio ? `${fila.titulo} (${fila.anio})` : fila.titulo;
}

function filaDe(valores, encabezado) {
  const tr = document.createElement('tr');
  for (const [i, valor] of valores.entries()) {
    const celda = document.createElement(i === encabezado ? 'th' : 'td');
    if (i === encabezado) celda.scope = 'row';
    celda.textContent = valor;
    tr.append(celda);
  }
  return tr;
}

function paginador(tipo, pagina, paginas) {
  $(`${tipo}-anterior`).disabled = pagina <= 1;
  $(`${tipo}-siguiente`).disabled = pagina >= paginas;
  $(`${tipo}-pagina`).textContent = `Página ${cantidad(pagina)} de ${cantidad(paginas)}`;
}

async function mostrarResumen() {
  try {
    const r = await consultar('/resumen');
    $('totales').replaceChildren(...[
      [r.peliculas, 'Películas en el catálogo'], [r.calificaciones, 'Calificaciones registradas'],
      [r.usuarios, 'Usuarios del dataset'], [r.evaluables, 'Usuarios en la Precisión@10'],
    ].map(([n, etiqueta]) => {
      const grupo = document.createElement('div');
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = etiqueta;
      dd.textContent = cantidad(n);
      grupo.append(dt, dd);
      return grupo;
    }));
    $('grupos').replaceChildren(...[
      `${cantidad(r.calificadas)} con al menos una calificación.`,
      `${cantidad(r.candidatas)} con ${r.minimo} calificaciones o más, el mínimo que usa la web.`,
      `${cantidad(r.peliculas_prueba)} con al menos una nota reservada para prueba.`,
      `${cantidad(r.una_nota)} con una sola nota y ${cantidad(r.sin_notas)} sin notas.`,
    ].map(texto => {
      const li = document.createElement('li');
      li.textContent = texto;
      return li;
    }));
    $('particion').textContent = `Para cada usuario se reservó su 20 % de calificaciones más recientes como prueba: ${cantidad(r.prueba)} en total. El modelo aprendió con las ${cantidad(r.entrenamiento)} anteriores, de las que las ${cantidad(r.validacion)} más recientes de cada usuario sirvieron para elegir el número de épocas antes del entrenamiento final. La Precisión@${r.k} se calcula para quienes tienen al menos ${r.k} notas de prueba.`;
    $('ausencias').textContent = `Está registrado el ${porcentaje.format(r.densidad)} de las ${cantidad(r.posibles)} combinaciones usuario–película. Las ${cantidad(r.sin_registro)} restantes son pares sin nota registrada; tampoco indican cuántas personas vieron cada película.`;
    $('resumen-estado').hidden = true;
    $('contexto').hidden = false;
  } catch {
    $('resumen-estado').textContent = 'No se pudieron cargar los conteos. Recarga para reintentar.';
  }
}

async function cargarCatalogo(pagina = 1) {
  const turno = ++solicitudCatalogo;
  const params = new URLSearchParams(filtrosCatalogo);
  params.set('pagina', pagina);
  $('catalogo-estado').textContent = 'Buscando películas…';
  try {
    const d = await consultar(`/peliculas?${params}`);
    if (turno !== solicitudCatalogo) return;
    paginaCatalogo = d.pagina;
    $('filas-catalogo').replaceChildren(...d.filas.map(f => filaDe([
      titulo(f), cantidad(f.usuarios), cantidad(f.prueba), f.candidata ? 'Cumple' : 'Por debajo',
    ], 0)));
    $('catalogo-estado').textContent = d.total ? `${cantidad(d.total)} películas encontradas.` : 'No hay películas con esa búsqueda y filtro.';
    paginador('catalogo', d.pagina, d.paginas);
  } catch {
    if (turno !== solicitudCatalogo) return;
    $('catalogo-estado').textContent = 'No se pudo buscar. Inténtalo de nuevo.';
    $('filas-catalogo').replaceChildren();
    paginador('catalogo', 1, 1);
  }
}

function mostrarPaginaUsuario(pagina) {
  paginaUsuario = pagina;
  const desde = (pagina - 1) * porPagina;
  const {k, evaluable} = usuarioActivo;
  $('filas-usuario').replaceChildren(...usuarioActivo.filas.slice(desde, desde + porPagina).map(f => {
    const tr = filaDe([f.puesto, titulo(f), nota(f.estimada), nota(f.real), cantidad(f.usuarios)], 1);
    tr.dataset.gusto = f.real >= 4 ? 'si' : 'no';
    if (evaluable && f.puesto <= k) tr.dataset.top = f.puesto === k ? 'ultimo' : 'si';
    return tr;
  }));
  paginador('usuario', pagina, Math.max(1, Math.ceil(usuarioActivo.prueba / porPagina)));
}

async function cargarUsuario() {
  const turno = ++solicitudUsuario;
  $('usuario-estado').textContent = 'Cargando el historial de prueba…';
  $('usuario-resultados').hidden = true;
  try {
    const d = await consultar(`/usuarios/${encodeURIComponent($('uid').value)}`);
    if (turno !== solicitudUsuario) return;
    usuarioActivo = d;
    $('usuario-estado').textContent = `Usuario ${d.usuario} · ${cantidad(d.total)} notas registradas · ${cantidad(d.entrenamiento)} en entrenamiento · ${cantidad(d.prueba)} en prueba.`;
    $('usuario-top').textContent = d.evaluable
      ? `${d.aciertos_top} aciertos de ${d.k} en el Top-${d.k}. Un acierto tiene al menos 4★ reales.`
      : `Tiene menos de ${d.k} notas reservadas. Sus notas se pueden consultar, pero no cuenta para la Precisión@${d.k}.`;
    $('usuario-resultados').hidden = false;
    $('paginas-usuario').hidden = d.prueba === 0;
    mostrarPaginaUsuario(1);
  } catch (error) {
    if (turno !== solicitudUsuario) return;
    $('usuario-estado').textContent = error.message === 'Ese usuario no figura en MovieLens.' ? error.message : 'No se pudo consultar el usuario.';
  }
}

$('buscar-peliculas').addEventListener('submit', e => {
  e.preventDefault();
  filtrosCatalogo = new URLSearchParams({q: $('consulta').value, filtro: $('filtro').value});
  cargarCatalogo();
});
$('catalogo-anterior').addEventListener('click', () => cargarCatalogo(paginaCatalogo - 1));
$('catalogo-siguiente').addEventListener('click', () => cargarCatalogo(paginaCatalogo + 1));
$('buscar-usuario').addEventListener('submit', e => { e.preventDefault(); cargarUsuario(); });
$('usuario-anterior').addEventListener('click', () => mostrarPaginaUsuario(paginaUsuario - 1));
$('usuario-siguiente').addEventListener('click', () => mostrarPaginaUsuario(paginaUsuario + 1));

const usuario = new URLSearchParams(location.search).get('usuario');
$('uid').value = usuario && /^\d+$/.test(usuario) ? usuario : '313';
mostrarResumen();
cargarCatalogo();
cargarUsuario();
