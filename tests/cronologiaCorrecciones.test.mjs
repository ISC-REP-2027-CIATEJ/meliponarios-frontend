import test from 'node:test';
import assert from 'node:assert/strict';
import { instanteVisible, ordenarAcontecimientos } from '../src/features/visits/fechasVisita.mjs';

test('la cronología usa el instante del registro y separa fechas ausentes', () => {
  const cambios = [
    { id: 'sin', fecha: null, programada: '2026-12-01' },
    { id: 'segundo', fecha: '2026-12-05T12:00:00-06:00', programada: '2026-12-28' },
    { id: 'primero', fecha: '2026-12-04T18:00:00Z', programada: '2026-12-31' },
    { id: 'inválida', fecha: 'fecha inválida' },
  ];
  const { conFecha, sinFecha } = ordenarAcontecimientos(cambios, 'fecha');
  assert.deepEqual(conFecha.map(c => c.id), ['primero', 'segundo']);
  assert.deepEqual(sinFecha.map(c => c.id), ['sin', 'inválida']);
  assert.match(instanteVisible('2026-12-05T18:00:00Z'), /12:00/);
});
