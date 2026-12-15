import test from 'node:test';
import assert from 'node:assert/strict';
import { TERMINOS_ACTUALIZACION, TERMINOS_PARRAFOS, TERMINOS_ROUTE } from '../src/features/legal/termsOfService.mjs';

test('los términos provisionales tienen ruta pública y texto completo', () => {
  assert.equal(TERMINOS_ROUTE, 'terminos-y-condiciones');
  assert.match(TERMINOS_ACTUALIZACION, /2026/);
  assert.equal(TERMINOS_PARRAFOS.length, 40);
  assert.ok(Object.isFrozen(TERMINOS_PARRAFOS));
  assert.ok(TERMINOS_PARRAFOS.every(parrafo => typeof parrafo === 'string' && parrafo.trim().length > 40));
  assert.match(TERMINOS_PARRAFOS[0], /denominada KaabMap/);
  assert.match(TERMINOS_PARRAFOS.at(-1), /^Al seleccionar la opción de aceptación/);
});
