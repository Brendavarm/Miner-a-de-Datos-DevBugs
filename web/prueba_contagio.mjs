// Comprobación del simulador de estrenos:  node web/prueba_contagio.mjs
import assert from 'node:assert/strict';
import {crear, entusiasmo, REGLAS} from './static/contagio-modelo.js';

const N = 610, actividad = Array.from({length: N}, (_, i) => 20 + i);
const correr = (nota, semilla = 1) => {
  const sim = crear({notas: Array(N).fill(nota), actividad, semilla});
  while (!sim.fin) sim.paso();
  return sim;
};

assert.equal(entusiasmo(3), 0);
assert.equal(entusiasmo(4), .5);
assert.equal(entusiasmo(5), 1);
assert.equal(correr(2).vistas, REGLAS.estreno, 'con notas bajas nadie la recomienda');
assert.ok(correr(5).vistas > .9 * N, 'con 5★ llega a casi todos');
assert.deepEqual(correr(4.2, 7).historia, correr(4.2, 7).historia, 'misma semilla, mismo resultado');
console.log('OK');
