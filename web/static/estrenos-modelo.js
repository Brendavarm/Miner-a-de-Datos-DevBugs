export const sedes = [
  {id: 'lapaz', nombre: 'La Paz', lon: -68.15, lat: -16.50, aforo: 240, stock: 135, interes: .94, lado: 'izq'},
  {id: 'mexico', nombre: 'Ciudad de México', lon: -99.13, lat: 19.43, aforo: 380, stock: 240, interes: .91, lado: 'izq'},
  {id: 'bogota', nombre: 'Bogotá', lon: -74.07, lat: 4.71, aforo: 280, stock: 145, interes: .82},
  {id: 'buenos-aires', nombre: 'Buenos Aires', lon: -58.38, lat: -34.60, aforo: 320, stock: 185, interes: .87},
  {id: 'madrid', nombre: 'Madrid', lon: -3.70, lat: 40.42, aforo: 310, stock: 170, interes: .85},
  {id: 'tokio', nombre: 'Tokio', lon: 139.69, lat: 35.69, aforo: 395, stock: 220, interes: .92, lado: 'izq'},
];
export const dias = Array.from({length: 17}, (_, i) => i - 6);
export const indiceEstreno = dias.indexOf(0);
export const productos = {entradas: 'Entradas de estreno', combo: 'Combo de palomitas', mixta: 'Entradas + combo'};
const demandaDiaria = [.055, .074, .079, .092, .107, .134, .35, .74, .67, .51, .44, .41, .34, .33, .31, .25, .22];

export function fechasDe(estreno) {
  const base = new Date(estreno + 'T12:00:00Z').getTime();
  return dias.map(dia => new Date(base + dia * 86400000));
}

function trayectoria(sede, posicion, fechas, plan) {
  const dirigida = plan && (plan.objetivo === 'todas' || plan.objetivo === sede.id);
  let entradas = 0, combos = 0, ocupadasEstreno = 0;
  return dias.map((dia, i) => {
    const preventa = dia < 0;
    const finSemana = [0, 5, 6].includes(fechas[i].getUTCDay());
    const variacion = .92 + ((posicion * 7 + i * 11) % 13) / 100;
    const impulsoEntradas = dirigida && preventa && plan.producto !== 'combo' ? 1 + plan.intensidad : 1;
    const demanda = Math.round(sede.aforo * sede.interes * demandaDiaria[i] * variacion
      * (finSemana ? 1.09 : 1) * impulsoEntradas);
    const cupo = dia <= 0 ? sede.aforo - ocupadasEstreno : sede.aforo;
    const entradasDia = Math.min(cupo, demanda);
    const impulsoCombos = dirigida && preventa && plan.producto !== 'entradas' ? plan.intensidad * .58 : 0;
    const combosDia = Math.min(sede.stock - combos, Math.round(entradasDia * (.19 + impulsoCombos)));
    entradas += entradasDia;
    combos += combosDia;
    if (dia <= 0) ocupadasEstreno += entradasDia;
    return {entradasDia, combosDia, entradas, combos, ocupadasEstreno, stockRestante: sede.stock - combos};
  });
}

export function comparar(estreno, plan) {
  const fechas = fechasDe(estreno);
  return sedes.map((sede, posicion) => ({
    ...sede,
    base: trayectoria(sede, posicion, fechas, null),
    campana: trayectoria(sede, posicion, fechas, plan),
  }));
}

export function agregar(sedesElegidas, escenario) {
  return dias.map((_, i) => {
    const conjunto = sedesElegidas.map(sede => sede[escenario][i]);
    return ['entradas', 'combos', 'ocupadasEstreno'].reduce((total, clave) => {
      total[clave] = conjunto.reduce((s, fila) => s + fila[clave], 0);
      return total;
    }, {});
  });
}
