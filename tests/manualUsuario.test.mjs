import test from 'node:test';
import assert from 'node:assert/strict';
import { manualPublicado } from '../src/features/adminManual/manualUsuario.mjs';

test('manual admite PDF por rango o completo y rechaza HTML, 404 y contenido falso', async () => {
  const url = '/kaabmap/documentos/manual-usuario-kaabmap.pdf';
  const signal = new AbortController().signal;
  for (const [body, tipo, status, esperado] of [
    ['%PDF-', 'application/pdf', 206, true],
    ['%PDF-1.7', 'application/pdf', 200, true],
    ['<!doctype html>', 'text/html', 200, false],
    ['<!doctype html>', 'application/pdf', 200, false],
    ['%PDF', 'application/pdf', 200, false],
    ['No existe', 'text/plain', 404, false],
  ]) {
    assert.equal(await manualPublicado(url, signal, async (ruta, opciones) => {
      assert.equal(ruta, url);
      assert.equal(opciones.headers.Range, 'bytes=0-4');
      assert.equal(opciones.signal, signal);
      assert.equal(opciones.redirect, 'error');
      return new Response(body, { status, headers: { 'content-type': tipo } });
    }), esperado);
  }
});

test('manual sin conexión permanece sin acciones publicadas', async () => {
  assert.equal(await manualPublicado('/manual.pdf', undefined, async () => { throw new TypeError('Sin conexión'); }), false);
});
