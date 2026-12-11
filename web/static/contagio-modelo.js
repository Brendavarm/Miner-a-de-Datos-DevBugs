// Boca a boca de una película entre 610 personas, una por cada usuario de MovieLens.
// Sin interfaz: crear() arma la simulación y paso() avanza un día. Con la misma semilla sale siempre lo mismo.
//
// Sale del modelo de regresión: la nota (0,5 a 5★) que cada persona le pondría a la película; si ya la
// calificó, su nota real. Cuanto más alta la nota, más la recomienda. Sale de los datos: cuánto habla de cine
// cada persona (cuántas películas calificó). Todo lo de REGLAS y el reparto por ciudades son supuestos.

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
  estreno: 8,      // personas que la ven el primer día
  charlas: .8,     // conversaciones por día de alguien que acaba de verla (más si habla mucho de cine)
  vidaMedia: 4,    // días en que se reduce a la mitad lo que habla de ella
  olvido: .1,      // por debajo de esto ya no habla de ella
  viaje: .25,      // parte de las conversaciones que es con otra ciudad
  tope: 240,       // días como máximo
};
export const SIN_VER = 0, LA_VIO = 1;

// Cuánto la recomienda según su nota: con 3★ o menos nada, con 4★ a medias, con 5★ todo lo que puede
export const entusiasmo = nota => Math.min(1, Math.max(0, (nota - 3) / 2));

function azar(semilla) {  // mulberry32
  let s = semilla >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Quien más películas califica, más habla de cine (promedio 1 entre todas las personas)
export function sociabilidad(actividad) {
  const orden = [...actividad].sort((a, b) => a - b);
  const mediana = orden[Math.floor(orden.length / 2)];
  const s = actividad.map(n => Math.min(2, Math.max(.5, Math.sqrt(n / mediana))));
  const media = s.reduce((a, b) => a + b, 0) / s.length;
  return s.map(v => v / media);
}
const fuerza = edad => 2 ** (-edad / REGLAS.vidaMedia);

export function crear({notas, actividad, semilla = 42, origen = 'los-angeles'}) {
  const rnd = azar(semilla);
  const N = notas.length, social = sociabilidad(actividad), ganas = notas.map(entusiasmo);
  const estado = new Uint8Array(N), dioVista = new Int16Array(N).fill(-1);

  // reparto por ciudad (MovieLens no trae país: se sortea, y siempre igual)
  const ciudadDe = new Uint8Array(N), vecinos = CIUDADES.map(() => []);
  const sorteo = azar(2026), mezcla = Array.from({length: N}, (_, i) => i);
  for (let i = N - 1; i > 0; i--) {
    const j = Math.floor(sorteo() * (i + 1));
    [mezcla[i], mezcla[j]] = [mezcla[j], mezcla[i]];
  }
  mezcla.forEach((bot, k) => { ciudadDe[bot] = k % CIUDADES.length; vecinos[k % CIUDADES.length].push(bot); });

  const sim = {dia: 0, N, notas, estado, ciudadDe, vecinos, vistas: 0, hablan: 0, historia: [], fin: null};
  const entero = n => Math.floor(rnd() * n);
  const poisson = media => {
    const limite = Math.exp(-media);
    let k = 0, p = rnd();
    while (p > limite) { k++; p *= rnd(); }
    return k;
  };
  const habla = i => estado[i] === LA_VIO && ganas[i] > 0 && fuerza(sim.dia - dioVista[i]) >= REGLAS.olvido;
  function ver(i) {
    if (estado[i] !== SIN_VER) return;
    estado[i] = LA_VIO;
    dioVista[i] = sim.dia;
    sim.vistas++;
  }
  function contar() {
    sim.hablan = 0;
    for (let i = 0; i < N; i++) if (habla(i)) sim.hablan++;
    sim.historia.push({dia: sim.dia, vistas: sim.vistas, hablan: sim.hablan});
  }

  sim.paso = () => {
    if (sim.fin) return [];
    sim.dia++;
    const nuevos = [], vuelos = [];
    for (let i = 0; i < N; i++) {
      if (!habla(i)) continue;
      const c = ciudadDe[i];
      for (let k = poisson(REGLAS.charlas * social[i] * fuerza(sim.dia - dioVista[i])); k > 0; k--) {
        const viaja = rnd() < REGLAS.viaje;
        const destino = viaja ? (c + 1 + entero(CIUDADES.length - 1)) % CIUDADES.length : c;
        const otro = vecinos[destino][entero(vecinos[destino].length)];
        if (estado[otro] === SIN_VER && rnd() < ganas[i]) {  // convence más cuanto mejor nota le pondría
          nuevos.push(otro);
          if (viaja) vuelos.push({de: c, a: destino});
        }
      }
    }
    nuevos.forEach(ver);
    contar();
    if (sim.vistas === N) sim.fin = 'todos';
    else if (sim.hablan === 0) sim.fin = 'apagado';
    else if (sim.dia >= REGLAS.tope) sim.fin = 'tope';
    return vuelos;
  };

  // día 0: el estreno
  const sala = vecinos[CIUDADES.findIndex(c => c.id === origen)];
  const libres = [...sala];
  for (let k = 0; k < REGLAS.estreno; k++) ver(libres.splice(entero(libres.length), 1)[0]);
  contar();
  if (sim.hablan === 0) sim.fin = 'apagado';
  return sim;
}
