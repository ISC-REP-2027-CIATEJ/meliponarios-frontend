import test from 'node:test';
import assert from 'node:assert/strict';
import { colorCategoria, COLORES_GRAFICA } from '../src/features/research/researchCharts.mjs';
import { crearImagenesDeGraficas } from '../src/features/research/renderGraficas.mjs';

test('el color pertenece a la categoría y permanece al ordenar, filtrar o cambiar de consulta', () => {
  const categorias = ['aprobada', 'enviada', 'correccion', 'borrador', 'municipio-1', 'especie-2'];
  const inicial = Object.fromEntries(categorias.map(id => [id, colorCategoria(id)]));
  for (const lista of [[...categorias].reverse(), ['enviada'], ['otra', ...categorias], ['especie-2', 'municipio-1']]) {
    for (const id of lista.filter(id => id in inicial)) assert.equal(colorCategoria(id), inicial[id]);
  }
  assert.equal(colorCategoria('enviada'), '#5C739C'); assert.notEqual(colorCategoria('enviada'), colorCategoria('aprobada'));
  assert.ok(COLORES_GRAFICA.includes(colorCategoria('especie-2')));
});

for (const tipo of ['horizontal', 'vertical', 'pastel', 'dona']) test('imagen exportada de ' + tipo + ' conserva el azul al dejar solo Enviada', async () => {
  const anterior = globalThis.document, dibujos = [];
  globalThis.document = { createElement() {
    const colores = []; dibujos.push(colores);
    const ctx = { fillStyle: '', fillRect() { colores.push(this.fillStyle); }, fill() { colores.push(this.fillStyle); }, fillText() {}, measureText: texto => ({ width: texto.length * 7 }), beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, arc() {}, closePath() {} };
    return { getContext: () => ctx, toBlob: fn => fn(new Blob(['png'], { type: 'image/png' })), toDataURL: () => 'data:image/png;base64,cG5n' };
  } };
  try {
    const enviada = { id: 'enviada', nombre: 'Enviada', total: 3 }, aprobada = { id: 'aprobada', nombre: 'Aprobada', total: 6 };
    const base = { id: 'fichas', titulo: 'Estado', unidad: 'Visitas', nota: 'Corte actual', tipo };
    await crearImagenesDeGraficas([{ ...base, filas: [aprobada, enviada] }, { ...base, filas: [enviada] }]);
    assert.ok(dibujos[0].includes(colorCategoria('enviada'))); assert.ok(dibujos[1].includes(colorCategoria('enviada')));
    assert.ok(!dibujos[1].includes(colorCategoria('aprobada')));
  } finally { globalThis.document = anterior; }
});
