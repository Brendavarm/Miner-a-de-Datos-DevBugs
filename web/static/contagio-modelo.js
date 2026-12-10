// Contagio de una película entre 610 bots, uno por usuario de MovieLens.
// Sin interfaz: crear() arma la simulación y paso() avanza un día. Con la misma semilla sale siempre lo mismo.
//
// Qué viene de los datos: la nota de cada bot (la real o la que estima el modelo del proyecto), su perfil de
// K-Means, cuántas películas calificó y, si se conoce, la taquilla real de la película en cada país (boom).
// Todo lo de REGLAS y el reparto de bots por ciudad son supuestos de la simulación.

// lado: dónde va el nombre respecto al punto. En Europa los puntos están algo separados para que no se monten.
export const CIUDADES = [
  {id: 'los-angeles', nombre: 'Los Ángeles', pais: 'US', lon: -118, lat: 34, lado: 'izq'},
  {id: 'nueva-york', nombre: 'Nueva York', pais: 'US', lon: -74, lat: 40.7, lado: 'der'},
  {id: 'mexico', nombre: 'Ciudad de México', pais: 'MX', lon: -99, lat: 19.4, lado: 'izq'},
  {id: 'bogota', nombre: 'Bogotá', pais: 'CO', lon: -74, lat: 4.7, lado: 'izq'},
  {id: 'la-paz', nombre: 'La Paz', pais: 'BO', lon: -68, lat: -16.5, lado: 'izq'},
  {id: 'sao-paulo', nombre: 'São Paulo', pais: 'BR', lon: -46.6, lat: -23.5, lado: 'der'},
  {id: 'buenos-aires', nombre: 'Buenos Aires', pais: 'AR', lon: -58.4, lat: -34.6, lado: 'der'},
  {id: 'londres', nombre: 'Londres', pais: 'GB', lon: -5, lat: 56.5, lado: 'izq'},
  {id: 'paris', nombre: 'París', pais: 'FR', lon: 2.3, lat: 47.5, lado: 'izq'},
  {id: 'madrid', nombre: 'Madrid', pais: 'ES', lon: -4.5, lat: 38.5, lado: 'izq'},
  {id: 'berlin', nombre: 'Berlín', pais: 'DE', lon: 14.5, lat: 53.5, lado: 'der'},
  {id: 'roma', nombre: 'Roma', pais: 'IT', lon: 13, lat: 42, lado: 'aba'},
  {id: 'estocolmo', nombre: 'Estocolmo', pais: 'SE', lon: 18.5, lat: 63, lado: 'arr'},
  {id: 'estambul', nombre: 'Estambul', pais: 'TR', lon: 30, lat: 40.5, lado: 'der'},
  {id: 'moscu', nombre: 'Moscú', pais: 'RU', lon: 38, lat: 56.5, lado: 'der'},
  {id: 'el-cairo', nombre: 'El Cairo', pais: 'EG', lon: 31, lat: 29, lado: 'der'},
  {id: 'lagos', nombre: 'Lagos', pais: 'NG', lon: 3.4, lat: 6.5, lado: 'izq'},
  {id: 'johannesburgo', nombre: 'Johannesburgo', pais: 'ZA', lon: 28, lat: -26, lado: 'der'},
  {id: 'bombay', nombre: 'Bombay', pais: 'IN', lon: 73, lat: 19, lado: 'izq'},
  {id: 'bangkok', nombre: 'Bangkok', pais: 'TH', lon: 100.5, lat: 14, lado: 'der'},
  {id: 'shanghai', nombre: 'Shanghái', pais: 'CN', lon: 119.5, lat: 30.5, lado: 'izq'},
  {id: 'seul', nombre: 'Seúl', pais: 'KR', lon: 126.5, lat: 39, lado: 'arr'},
  {id: 'tokio', nombre: 'Tokio', pais: 'JP', lon: 140, lat: 36, lado: 'der'},
  {id: 'sidney', nombre: 'Sídney', pais: 'AU', lon: 150, lat: -33.5, lado: 'der'},
];
export const REGLAS = {
  gusta: 4,            // estrellas desde las que un bot recomienda la película
  estreno: 8,          // invitados a la primera función
  contactos: .7,       // conversaciones por día de quien la acaba de ver
  convencer: .5,       // probabilidad de que una conversación lleve a verla
  vidaMedia: 7,        // días en que se reduce a la mitad lo que habla de ella
  olvido: .1,          // por debajo de esto deja de recomendarla
  viaje: .25,          // parte de las conversaciones que es con otra ciudad
  // el éxito real en cada país hace más o menos fácil convencer allí; normal = lo que vende un éxito corriente
  boom: {normal: {entradas: 8, dolares: .5}, exponente: .7, min: .4, max: 2},
  viral: {prob: .04, interes: .05, factor: 1.8, dias: 4},
  rivales: {desde: .1, base: .005, extra: .015},  // otros estrenos: crecen cuando la película ya se nota
  promos: 3, invitados: 6, cadaPromo: 4, caida: .5, sinVer: .4,
  fin: {fraccion: .1, dias: 3}, tope: 240,
};
export const SIN_VER = 0, RECOMIENDA = 1, NO_GUSTO = 2, YA_NO_HABLA = 3;

function azar(semilla) {  // mulberry32
  let s = semilla >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Quien más películas califica, más habla de cine y más le hablan de él (promedio 1 entre todos los bots)
export function sociabilidad(actividad) {
  const orden = [...actividad].sort((a, b) => a - b);
  const mediana = orden[Math.floor(orden.length / 2)];
  const s = actividad.map(n => Math.min(2, Math.max(.5, Math.sqrt(n / mediana))));
  const media = s.reduce((a, b) => a + b, 0) / s.length;
  return s.map(v => v / media);
}
const fuerza = edad => 2 ** (-edad / REGLAS.vidaMedia);

// R: a cuántos bots convence, de media, cada nuevo espectador. Por encima de 1 se propaga; por debajo se apaga
export function reproductivo(notas, social, pega) {
  let dias = 0;
  for (let edad = 1; fuerza(edad) >= REGLAS.olvido; edad++) dias += fuerza(edad);
  // social al cuadrado: quien más conversa llega antes a verla y además la cuenta más
  const porBot = notas.reduce((t, nota, i) => t + (nota >= REGLAS.gusta ? social[i] ** 2 : 0), 0) / notas.length;
  return REGLAS.contactos * REGLAS.convencer * dias * porBot * pega.reduce((a, b) => a + b, 0) / pega.length;
}

// Cuánto más fácil es convencer en cada ciudad según su taquilla real: 1 es lo normal
export function empuje(boom) {
  if (!boom) return CIUDADES.map(() => 1);
  const {normal, exponente, min, max} = REGLAS.boom;
  const datos = CIUDADES.map(c => boom.paises[c.pais]?.boom);
  const hay = datos.filter(v => v !== undefined);
  // punto medio entre un éxito corriente y lo que vendió esta película: cuentan el éxito total y las diferencias
  const medio = Math.sqrt(normal[boom.unidad] * hay.reduce((a, b) => a + b, 0) / hay.length);
  const pega = datos.map(v => v === undefined ? v : Math.min(max, Math.max(min, (v / medio) ** exponente)));
  const tipico = pega.filter(v => v !== undefined).reduce((a, b) => a + b, 0) / hay.length;
  return pega.map(v => v ?? tipico);  // sin dato: como la media de las que sí lo tienen
}

export function crear({notas, actividad, boom = null, semilla = 42, origen = 'los-angeles', piloto = true}) {
  const rnd = azar(semilla);
  const N = notas.length;
  const social = sociabilidad(actividad), masSocial = Math.max(...social), pega = empuje(boom);
  const estado = new Uint8Array(N), dioVista = new Int16Array(N).fill(-1);

  // reparto de bots por ciudad (MovieLens no trae país: se sortea, y siempre igual)
  const ciudadDe = new Uint8Array(N);
  const sorteo = azar(2026), mezcla = Array.from({length: N}, (_, i) => i);
  for (let i = N - 1; i > 0; i--) {
    const j = Math.floor(sorteo() * (i + 1));
    [mezcla[i], mezcla[j]] = [mezcla[j], mezcla[i]];
  }
  const vecinos = CIUDADES.map(() => []);
  mezcla.forEach((bot, k) => {
    const c = k % CIUDADES.length;
    ciudadDe[bot] = c;
    vecinos[c].push(bot);
  });

  const sim = {
    dia: 0, N, estado, ciudadDe, vecinos, piloto, r: reproductivo(notas, social, pega),
    interes: 0, maximo: 0, diaMaximo: 0, vistas: 0, rivales: 0, promos: REGLAS.promos,
    historia: [], vistasCiudad: CIUDADES.map(() => 0), fin: null,
  };
  const viral = CIUDADES.map(() => 0);
  let bajos = 0, ultimaPromo = -99, salida = null;

  const entero = n => Math.floor(rnd() * n);
  const poisson = media => {
    const limite = Math.exp(-media);
    let k = 0, p = rnd();
    while (p > limite) { k++; p *= rnd(); }
    return k;
  };
  function conocido(c) {  // con quién conversa: es más fácil dar con quien más habla de cine
    for (;;) {
      const i = vecinos[c][entero(vecinos[c].length)];
      if (rnd() * masSocial < social[i]) return i;
    }
  }
  function ver(i) {
    if (estado[i] !== SIN_VER) return false;
    const c = ciudadDe[i];
    estado[i] = notas[i] >= REGLAS.gusta ? RECOMIENDA : NO_GUSTO;
    dioVista[i] = sim.dia;
    sim.vistas++;
    if (++sim.vistasCiudad[c] === 1 && sim.dia > 0) salida.eventos.push({tipo: 'ciudad', ciudad: c});
    return true;
  }
  function invitar(c, cuantos) {
    const libres = vecinos[c].filter(i => estado[i] === SIN_VER);
    for (let k = 0; k < cuantos && libres.length; k++) ver(libres.splice(entero(libres.length), 1)[0]);
  }
  function medir() {
    let suma = 0;
    for (let i = 0; i < N; i++) if (estado[i] === RECOMIENDA) suma += fuerza(sim.dia - dioVista[i]);
    sim.interes = suma / N;
    if (sim.interes > sim.maximo) { sim.maximo = sim.interes; sim.diaMaximo = sim.dia; }
    sim.historia.push({dia: sim.dia, interes: sim.interes, vistas: sim.vistas, rivales: sim.rivales});
  }
  const sinVer = c => 1 - sim.vistasCiudad[c] / vecinos[c].length;

  sim.promocionar = (c, quien = 'persona') => {  // la única intervención posible; el piloto usa la misma
    if (sim.fin || sim.promos === 0 || sinVer(c) === 0) return false;
    sim.promos--;
    ultimaPromo = sim.dia;
    const propia = salida === null;
    if (propia) salida = {vuelos: [], eventos: []};
    salida.eventos.push({tipo: 'promo', ciudad: c, quien});
    invitar(c, REGLAS.invitados);
    const eventos = salida.eventos;
    if (propia) salida = null;
    return eventos;
  };

  sim.paso = () => {
    if (sim.fin) return {vuelos: [], eventos: []};
    sim.dia++;
    salida = {vuelos: [], eventos: []};

    const parte = sim.vistas / N;
    if (parte >= REGLAS.rivales.desde) {
      if (sim.rivales === 0) salida.eventos.push({tipo: 'rivales'});
      sim.rivales = Math.min(1, sim.rivales + REGLAS.rivales.base + REGLAS.rivales.extra * parte);
    }
    CIUDADES.forEach((_, c) => { if (viral[c] > 0) viral[c]--; });
    if (sim.interes >= REGLAS.viral.interes && rnd() < REGLAS.viral.prob) {
      const c = entero(CIUDADES.length);
      if (sim.vistasCiudad[c] > 0 && sinVer(c) > .1) {
        viral[c] = REGLAS.viral.dias;
        salida.eventos.push({tipo: 'viral', ciudad: c});
      }
    }

    const nuevos = [];
    for (let i = 0; i < N; i++) {
      if (estado[i] !== RECOMIENDA) continue;
      const f = fuerza(sim.dia - dioVista[i]);
      if (f < REGLAS.olvido) { estado[i] = YA_NO_HABLA; continue; }
      const c = ciudadDe[i];
      const charlas = poisson(REGLAS.contactos * social[i] * f * (viral[c] ? REGLAS.viral.factor : 1));
      for (let k = 0; k < charlas; k++) {
        const viaja = rnd() < REGLAS.viaje;
        const destino = viaja ? (c + 1 + entero(CIUDADES.length - 1)) % CIUDADES.length : c;
        const otro = conocido(destino);
        if (estado[otro] === SIN_VER && rnd() < REGLAS.convencer * pega[destino] * (1 - sim.rivales)) {
          nuevos.push(otro);
          if (viaja) salida.vuelos.push({de: c, a: destino});
        }
      }
    }
    nuevos.forEach(ver);
    medir();

    // piloto automático: si el interés cae, promociona donde más falta por verla y mejor funciona
    const masLibre = CIUDADES.map((_, c) => c).sort((a, b) => sinVer(b) * pega[b] - sinVer(a) * pega[a])[0];
    const puedePromo = sim.piloto && sim.promos > 0 && sinVer(masLibre) >= REGLAS.sinVer;
    if (puedePromo && sim.interes <= REGLAS.caida * sim.maximo && sim.dia - ultimaPromo >= REGLAS.cadaPromo) {
      sim.promocionar(masLibre, 'piloto');
      bajos = 0;
    } else {
      bajos = sim.interes <= REGLAS.fin.fraccion * sim.maximo ? bajos + 1 : 0;
    }
    const acabo = bajos >= REGLAS.fin.dias && !puedePromo;
    if (acabo || sim.vistas === N || sim.dia >= REGLAS.tope) {
      sim.fin = sim.vistas === N ? 'todos' : sim.maximo === 0 ? 'nadie' : acabo ? 'interes' : 'tope';
    }
    const hecho = salida;
    salida = null;
    return hecho;
  };

  // día 0: el estreno
  salida = {vuelos: [], eventos: []};
  invitar(CIUDADES.findIndex(c => c.id === origen), REGLAS.estreno);
  salida = null;
  medir();
  return sim;
}
