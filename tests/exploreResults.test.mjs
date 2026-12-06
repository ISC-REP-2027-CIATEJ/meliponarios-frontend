import test from 'node:test';
import assert from 'node:assert/strict';
import { dentroDelArea, mismaArea, paginasNumeradas, TARJETAS_POR_PAGINA } from '../src/pages/Explore/exploreResults.mjs';

const area = { sur: 20, norte: 22, oeste: -90, este: -87, zoom: 9 };

test('los límites visibles incluyen puntos en el borde y descartan los que quedan fuera', () => {
  assert.equal(dentroDelArea([20, -90], area), true);
  assert.equal(dentroDelArea([22, -87], area), true);
  assert.equal(dentroDelArea([22.1, -89], area), false);
  assert.equal(dentroDelArea([21, -90.1], area), false);
  assert.equal(dentroDelArea([21, -89], null), false);
});

test('la selección funciona en una copia del mapa y cuando se cruza el antimeridiano', () => {
  assert.equal(dentroDelArea([21, -89], { ...area, oeste: 270, este: 273 }), true);
  const cruzado = { ...area, oeste: 170, este: 190 };
  assert.equal(dentroDelArea([21, -175], cruzado), true);
  assert.equal(dentroDelArea([21, -160], cruzado), false);
  assert.equal(dentroDelArea([21, -160], { ...cruzado, oeste: -380, este: 100 }), true);
});

test('un evento repetido no cambia el área y un cambio de límites o zoom sí', () => {
  assert.equal(mismaArea(null, area), false);
  assert.equal(mismaArea(area, { ...area }), true);
  assert.equal(mismaArea(area, { ...area, norte: 22 + 1e-9 }), true);
  assert.equal(mismaArea(area, { ...area, oeste: -89 }), false);
  assert.equal(mismaArea(area, { ...area, zoom: 10 }), false);
});

test('las páginas presentan numeración única, incluidos los extremos del intervalo', () => {
  const total = Math.ceil(45 / TARJETAS_POR_PAGINA);
  assert.deepEqual(paginasNumeradas(2, total), [1, 2, 3]);
  assert.deepEqual(paginasNumeradas(1, 1), [1]);
  assert.deepEqual(paginasNumeradas(5, 10), [1, 4, 5, 6, 10]);
  assert.deepEqual(paginasNumeradas(10, 10), [1, 9, 10]);
});
