import test from 'node:test';
import assert from 'node:assert/strict';
import { crearInventarioApi } from '../src/features/research/inventarioApi.mjs';
import { crearReporte, FILTROS_INICIALES, resumirInventario } from '../src/features/research/inventarioModel.mjs';
import { exportarReporte, prepararHojasExcel } from '../src/features/research/exportarInventario.mjs';
import { simularBackend, estadoAcceso, id, ahora, instante, registroInventario } from './fixtures/reportesBackend.mjs';

const real = (rol = 2) => { const s = simularBackend(rol); return { ...s, api: crearInventarioApi(s.cliente, ahora) }; };
test('inventario real recupera 501 registros del mismo corte con paginación de 250', async () => {
  const { api, estado } = real(); estado.registros = Array.from({ length: 501 }, (_, i) => registroInventario(i + 100));
  const datos = await api.consultar(id(1), 2);
  assert.equal(datos.modo, 'real'); assert.equal(datos.registros.length, 501); assert.equal(datos.snapshotId, id(9000));
  const llamadas = estado.llamadas.filter(c => c.nombre !== 'kaabmap_mfa_estado');
  assert.deepEqual(llamadas.map(c => c.args.p_offset), [0, 250, 500]);
  assert.deepEqual(llamadas.map(c => c.args.p_snapshot_id), [null, id(9000), id(9000)]);
  assert.ok(llamadas.every(c => c.nombre === 'investigador_inventario_territorial_snapshot' && c.args.p_limite === 250));
  assert.equal(resumirInventario(datos.registros).cajas.total, 0); assert.equal(resumirInventario(datos.registros).jobones.total, null);
});

test('consulta vacía del servidor es real y completa, sin cargar ejemplos como alternativa', async () => {
  const { api, estado } = real(); estado.registros = [];
  const datos = await api.consultar(id(1), 2); assert.deepEqual(datos.registros, []); assert.equal(datos.modo, 'real');
  assert.equal(estado.llamadas.filter(c => c.nombre.includes('inventario')).length, 1);
});

test('nombre común nulo usa el científico; cajas cero y jobones sin dato mantienen su significado', async () => {
  const { api, estado } = real(); estado.registros = [registroInventario(100)]; estado.registros[0].inventario[0].nombreComun = null;
  const datos = await api.consultar(id(1), 2), especie = datos.registros[0].inventario[0];
  assert.equal(especie.nombreComun, 'Melipona beecheii'); assert.equal(especie.cajas, 0); assert.equal(especie.jobones, null);
});

test('sin ficha técnica aprobada no inventa especies ni conteos del cliente', async () => {
  const { api, estado } = real(); estado.registros = [registroInventario(100, { fechaFicha: null, inventarioVerificado: false, inventario: [] })];
  const datos = await api.consultar(id(1), 2), resumen = resumirInventario(datos.registros);
  assert.equal(resumen.meliponarios, 1); assert.equal(resumen.especies, 0); assert.equal(resumen.cajas.total, null); assert.equal(resumen.sinInventario, 1);
});

test('roles 1 y 2 pueden consultar; administración necesita un segundo factor verificado', async () => {
  const { api, estado } = real(1); const datos = await api.consultar(id(1), 1); assert.equal(datos.rol, 1);
  const reporte = crearReporte({ datos, filtros: FILTROS_INICIALES, incluirGraficas: false });
  assert.match(prepararHojasExcel(reporte)[0].data[0][0].value, /ADMINISTRACIÓN/);
  estado.llamadas = []; estado.mfa = estadoAcceso(1, { aal: 'aal1', requiereVerificacion: true });
  await assert.rejects(api.consultar(id(1), 1), /dos pasos/); assert.ok(!estado.llamadas.some(c => c.nombre.includes('inventario')));
  for (const rol of [3, 4, 5]) { estado.llamadas = []; await assert.rejects(api.consultar(id(1), rol)); assert.equal(estado.llamadas.length, 0); }
});

test('modo de ejemplo, corte distinto, totales, filtros o metadatos cambiantes se rechazan por completo', async () => {
  const cambios = [
    (d) => { d.modo = 'ejemplo'; }, (d) => { d.snapshotId = id(9900); }, (d) => { d.fechaConsulta = '2026-11-29T18:01:00Z'; },
    (d) => { d.expiraEn = '2026-11-29T18:31:00Z'; }, (d) => { d.paginacion.totalRegistros++; }, (d) => { d.indicadores.totalMeliponarios++; },
    (d) => { d.filtros.zonaId = id(7002); }, (d) => { delete d.filtros.fechaFin; }, (d) => { d.paginacion.offset = 0; },
    (d) => { d.paginacion.hayMas = true; }, (d) => { d.paginacion.siguienteOffset = 500; },
  ];
  for (const cambiar of cambios) {
    const { api, estado } = real();
    estado.despues = (r, c) => { if (c.nombre.includes('snapshot') && c.args.p_offset) cambiar(r.data); };
    await assert.rejects(api.consultar(id(1), 2), /incompleto|corte/);
  }
});

test('página truncada, duplicado, campo ausente o especie duplicada no producen reportes parciales', async () => {
  for (const fallo of ['truncada', 'duplicada', 'especie', 'cantidad', 'verificacion']) {
    const { api, estado } = real();
    estado.despues = (r, c) => {
      if (!c.nombre.includes('snapshot')) return;
      if (fallo === 'truncada' && !c.args.p_offset) r.data.registros.pop();
      if (fallo === 'duplicada' && c.args.p_offset) r.data.registros[0].id = estado.registros[0].id;
      if (fallo === 'especie') r.data.registros[0].inventario.push({ ...r.data.registros[0].inventario[0] });
      if (fallo === 'cantidad') delete r.data.registros[0].inventario[0].cajas;
      if (fallo === 'verificacion') delete r.data.registros[0].inventarioVerificado;
    };
    await assert.rejects(api.consultar(id(1), 2));
  }
});

test('snapshot vencido durante la lectura y sesión cambiada no entregan datos', async () => {
  const { cliente, estado } = simularBackend(2); let reloj = ahora(); const api = crearInventarioApi(cliente, () => reloj);
  estado.despues = (_, c) => { if (c.nombre.includes('snapshot') && c.args.p_offset) reloj += 31 * 60 * 1000; };
  await assert.rejects(api.consultar(id(1), 2), /expiró/);
  const otra = real(); otra.estado.despues = (_, c) => { if (c.nombre.includes('snapshot')) otra.estado.usuario = id(99); };
  await assert.rejects(otra.api.consultar(id(1), 2), /sesión cambió/);
});

test('errores de permisos, RPC ausente y cancelación conservan el error sin inventario simulado', async () => {
  const { api, estado } = real();
  for (const [code, texto] of [['42501', /acceso/], ['PGRST202', /backend/]]) { estado.error = { code }; await assert.rejects(api.consultar(id(1), 2), texto); }
  const controller = new AbortController(); controller.abort(); estado.llamadas = [];
  await assert.rejects(api.consultar(id(1), 2, { signal: controller.signal }), { name: 'AbortError' }); assert.equal(estado.llamadas.length, 0);
});

test('el reporte real captura rol, corte, fecha, selección y criterios sin exportar identificadores privados', async () => {
  const { api, estado } = real(); estado.registros = [registroInventario(100), registroInventario(101)];
  const datos = await api.consultar(id(1), 2);
  const reporte = crearReporte({ datos, filtros: FILTROS_INICIALES, seleccion: [id(100)], alcance: 'seleccionados', incluirGraficas: false, ahora: instante });
  assert.equal(reporte.registros.length, 1); assert.equal(reporte.snapshotId, id(9000)); assert.equal(reporte.rol, 2); assert.equal(reporte.actor, id(1));
  assert.equal(reporte.modo, 'real'); assert.equal(reporte.expiraEn, '2026-11-29T18:30:00Z');
  await api.autorizarExportacion(reporte);
});

test('no descarga si falta revalidación, si expira el corte o si la cuenta cambia al terminar el archivo', async () => {
  const { api, estado } = real(); estado.registros = [registroInventario(100)];
  const datos = await api.consultar(id(1), 2), reporte = crearReporte({ datos, filtros: FILTROS_INICIALES, incluirGraficas: false, ahora: instante });
  await assert.rejects(exportarReporte(reporte, 'xlsx'), /validar|sesión|acceso/);
  await assert.rejects(api.autorizarExportacion({ ...reporte, expiraEn: '2026-11-29T17:59:59Z' }), /expiró/);
  const anterior = globalThis.document; let clics = 0, comprobaciones = 0;
  globalThis.document = { createElement: () => ({ click() { clics++; }, remove() {} }), body: { appendChild() {} } };
  try {
    await assert.rejects(exportarReporte(reporte, 'xlsx', async () => { comprobaciones++; if (comprobaciones === 2) estado.usuario = id(99); await api.autorizarExportacion(reporte); }), /sesión cambió/);
    assert.equal(comprobaciones, 2); assert.equal(clics, 0);
  } finally { globalThis.document = anterior; }
});
