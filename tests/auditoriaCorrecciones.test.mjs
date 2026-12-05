import test from 'node:test';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { normalizarExportacionAuditoria, cambiosEvento, normalizarEventosAuditoria } from '../src/features/audit/auditModel.mjs';
import { errorAuditoria } from '../src/features/audit/auditErrors.mjs';
import { hojasAuditoria, crearArchivoAuditoria } from '../src/features/audit/exportarAuditoria.mjs';
import { crearAuditoriaApi } from '../src/features/audit/auditApi.mjs';
import { actorAuditoria, eventoAuditoria, exportacionAuditoria, filtrosAuditoria } from './fixtures/auditoria.mjs';

test('regresión del contrato SQL recibido: filtros es texto y los eventos de exportación no traen cambios crudos', async () => {
  const fila = eventoAuditoria(); delete fila.cambios;
  for (const formato of ['pdf', 'xlsx']) {
    const respuesta = exportacionAuditoria({ formato, filtros: 'desde: 01/12/2026 00:00; hasta: 01/01/2027 00:00', eventos: [fila] });
    const reporte = normalizarExportacionAuditoria(respuesta, filtrosAuditoria, formato);
    assert.equal(typeof reporte.filtrosServidor, 'string');
    const bitacora = hojasAuditoria(reporte).find(hoja => hoja.sheet === 'Bitácora');
    assert(bitacora.data[bitacora.stickyRowsCount].some(celda => celda.value.includes('Trabajador de campo')));
    const fuenteBase64 = (await readFile(new URL('../src/features/research/assets/DejaVuSans.ttf', import.meta.url))).toString('base64');
    assert((await crearArchivoAuditoria(reporte, { fuenteBase64 })).size > 0);
  }
});
test('INSERT y DELETE: las claves JSON nulas no convierten un valor que no aplica en un dato vacío', () => {
  const [creacion, borrado] = normalizarEventosAuditoria([
    eventoAuditoria({ id: 120, operacion: 'INSERT', cambios_legibles: [{ campo: 'nombre', anterior: null, nuevo: 'Nuevo' }] }),
    eventoAuditoria({ id: 119, operacion: 'DELETE', cambios_legibles: [{ campo: 'nombre', anterior: 'Anterior', nuevo: null }] }),
  ], filtrosAuditoria);
  assert.equal(cambiosEvento(creacion)[0].tieneAnterior, false);
  assert.equal(cambiosEvento(borrado)[0].tieneNuevo, false);
});
test('error del servidor: conserva código y mensaje de soporte sin divulgar tokens, detalles de filas o claves', () => {
  const error = errorAuditoria({ code: '23514', message: 'restricción incumplida eyJabc.def.ghi authorization=secreto',
    details: 'Fila privada que no se comparte', hint: 'Texto adicional no necesario' }, 'admin_exportar_bitacora', 400);
  assert(error.message.includes('23514'));
  assert(!error.message.includes('MFA'));
  assert(error.diagnostico.mensaje.includes('restricción incumplida'));
  assert(!JSON.stringify(error.diagnostico).includes('eyJabc.def.ghi'));
  assert(!JSON.stringify(error.diagnostico).includes('secreto'));
  assert(!JSON.stringify(error.diagnostico).includes('Fila privada'));
});
test('la exportación usa POST, desactiva reintentos y entrega el error real después de pasar MFA', async () => {
  const llamadas = [];
  const cliente = { auth: { getUser: async () => ({ data: { user: { id: actorAuditoria } } }) },
    rpc(nombre, args, opciones) {
      llamadas.push({ nombre, args, opciones });
      if (nombre === 'kaabmap_mfa_estado') return Promise.resolve({ data: {
        rolId: 1, obligatorio: true, factorVerificado: true, requiereVerificacion: false, aal: 'aal2',
      }, error: null });
      const peticion = Promise.resolve({ data: null, error: { code: '23514', message: 'restricción concreta del servidor' }, status: 400 });
      peticion.retry = valor => { llamadas.push({ reintentos: valor }); return peticion; };
      return peticion;
    } };
  await assert.rejects(crearAuditoriaApi(cliente).exportar(actorAuditoria, filtrosAuditoria, 'pdf'),
    error => error.code === '23514' && error.diagnostico.mensaje === 'restricción concreta del servidor');
  assert.deepEqual(llamadas.find(llamada => llamada.nombre === 'admin_exportar_bitacora').opciones, { get: false, head: false });
  assert.equal(llamadas.filter(llamada => llamada.nombre === 'admin_exportar_bitacora').length, 1);
  assert(llamadas.some(llamada => llamada.reintentos === false));
});
