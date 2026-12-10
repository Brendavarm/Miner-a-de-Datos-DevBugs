// Contagio de una película entre 610 bots, uno por usuario de MovieLens.
// Sin interfaz: crear() arma la simulación y paso() avanza un día. Con la misma semilla sale siempre lo mismo.
//
// Qué viene de los datos: la nota de cada bot (la real o la que estima el modelo del proyecto), su perfil de
// K-Means y cuántas películas calificó. Todo lo de REGLAS y CIUDADES es un supuesto de la simulación.

export const CIUDADES = [
  {id: 'lapaz', nombre: 'La Paz', lon: -68.15, lat: -16.50, bots: 100, lado: 'izq'},
  {id: 'mexico', nombre: 'Ciudad de México', lon: -99.13, lat: 19.43, bots: 120, lado: 'izq'},
  {id: 'bogota', nombre: 'Bogotá', lon: -74.07, lat: 4.71, bots: 90},
  {id: 'buenos-aires', nombre: 'Buenos Aires', lon: -58.38, lat: -34.60, bots: 100},
  {id: 'madrid', nombre: 'Madrid', lon: -3.70, lat: 40.42, bots: 90},
  {id: 'tokio', nombre: 'Tokio', lon: 139.69, lat: 35.69, bots: 110, lado: 'izq'},
];
export const REGLAS = {
  gusta: 4,            // estrellas desde las que un bot recomienda la película
  estreno: 8,          // invitados a la primera función
  contactos: .65,      // conversaciones por día de quien la acaba de ver
  convencer: .5,       // probabilidad de que una conversación lleve a verla
  vidaMedia: 7,        // días en que se reduce a la mitad lo que habla de ella
  olvido: .1,          // por debajo de esto deja de recomendarla
  viaje: .06,          // parte de las conversaciones que es con otra ciudad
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
export function reproductivo(notas, social) {
  let dias = 0;
  for (let edad = 1; fuerza(edad) >= REGLAS.olvido; edad++) dias += fuerza(edad);
  // social al cuadrado: quien más conversa llega antes a verla y además la cuenta más
  const porBot = notas.reduce((t, nota, i) => t + (nota >= REGLAS.gusta ? social[i] ** 2 : 0), 0) / notas.length;
  return REGLAS.contactos * REGLAS.convencer * dias * porBot;
}

export function crear({notas, actividad, semilla = 42, origen = 'lapaz', piloto = true}) {
  const rnd = azar(semilla);
  const N = notas.length;
  const social = sociabilidad(actividad), masSocial = Math.max(...social);
  const estado = new Uint8Array(N), dioVista = new Int16Array(N).fill(-1);

  // reparto de bots por ciudad (MovieLens no trae país: se sortea, y siempre igual)
  const ciudadDe = new Uint8Array(N);
  const sorteo = azar(2026), mezcla = Array.from({length: N}, (_, i) => i);
  for (let i = N - 1; i > 0; i--) {
    const j = Math.floor(sorteo() * (i + 1));
    [mezcla[i], mezcla[j]] = [mezcla[j], mezcla[i]];
  }
  const vecinos = CIUDADES.map(() => []);
  let puesto = 0;
  CIUDADES.forEach((ciudad, c) => {
    for (let k = 0; k < ciudad.bots && puesto < N; k++, puesto++) {
      ciudadDe[mezcla[puesto]] = c;
      vecinos[c].push(mezcla[puesto]);
    }
  });

  const sim = {
    dia: 0, N, estado, ciudadDe, vecinos, piloto, r: reproductivo(notas, social),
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
        if (estado[otro] === SIN_VER && rnd() < REGLAS.convencer * (1 - sim.rivales)) {
          nuevos.push(otro);
          if (viaja) salida.vuelos.push({de: c, a: destino});
        }
      }
    }
    nuevos.forEach(ver);
    medir();

    // piloto automático: si el interés cae, promociona donde más gente falta por verla
    const masLibre = CIUDADES.map((_, c) => c).sort((a, b) => sinVer(b) - sinVer(a))[0];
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
