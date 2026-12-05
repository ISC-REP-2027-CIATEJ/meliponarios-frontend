import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { puedeAbrirReportes, rutaReportes, rolRutaReportes, esRutaReportes } from '../src/features/reports/reportRoutes.mjs';
import { autorizarReporte } from '../src/features/reports/reportAccess.mjs';
import { crearReportesTrabajadorApi, normalizarAsignacionesTrabajador } from '../src/features/visits/reporteTrabajadorApi.mjs';
import { crearReportesCoordinadorApi } from '../src/features/visits/reporteCoordinadorApi.mjs';
import { crearReporteCoordinador, columnasReporteVisitas, valoresVisitaReporte, filtrarVisitasReporte, GRAFICAS_REPORTE_TRABAJADOR, graficasVisitas, resumenVisitas, validarConsultaVisitas } from '../src/features/visits/reporteCoordinadorModel.mjs';
import { prepararExcelCoordinador, crearExcelCoordinador, crearPdfCoordinador, nombreReporteCoordinador } from '../src/features/visits/exportarReporteCoordinador.mjs';
import { simularBackend, id, asignacion } from './fixtures/reportesBackend.mjs';

const calendario = { fuente: 'agenda', inicio: '2026-11-01', fin: '2026-11-30' };
const vigentes = { fuente: 'asignaciones', todoHistorial: true };
const propio = () => { const s = simularBackend(); return { ...s, api: crearReportesTrabajadorApi(s.cliente) }; };

test('cada uno de los cuatro roles tiene su ruta y solo abre sus reportes', () => {
  for (const rol of [1, 2, 3, 4]) {
    const ruta = rutaReportes({ roleId: String(rol) });
    assert.equal(rolRutaReportes(ruta), rol); assert.ok(esRutaReportes(ruta)); assert.ok(puedeAbrirReportes({ roleId: rol }, 'reportes'));
    for (const otro of [1, 2, 3, 4]) assert.equal(puedeAbrirReportes({ roleId: otro }, ruta), otro === rol);
  }
  for (const user of [null, {}, { roleId: 5 }, { roleId: 99 }]) { assert.equal(rutaReportes(user), null); assert.equal(puedeAbrirReportes(user, 'reportes'), false); }
  assert.equal(esRutaReportes('reportes/ajeno'), false);
});

test('acceso comprueba identidad y MFA sin leer perfiles protegidos', async () => {
  const { cliente, estado } = simularBackend();
  await autorizarReporte(cliente, id(1), 4);
  assert.deepEqual(estado.llamadas.map(c => c.nombre), ['kaabmap_mfa_estado']);
  estado.usuario = id(99);
  await assert.rejects(autorizarReporte(cliente, id(1), 4), /sesión cambió/);
  assert.equal(estado.llamadas.length, 1);
});

test('un factor opcional verificado también exige aal2 para leer o descargar', async () => {
  const { api, estado } = propio();
  estado.mfa.factorVerificado = true; estado.mfa.requiereVerificacion = true;
  await assert.rejects(api.consultar(id(1), calendario), /dos pasos/);
  assert.deepEqual(estado.llamadas.map(c => c.nombre), ['kaabmap_mfa_estado']);
  estado.mfa.aal = 'aal2'; estado.mfa.requiereVerificacion = false;
  assert.equal((await api.consultar(id(1), calendario)).filas.length, 12);
});

test('respuestas de seguridad incompletas, contradictorias o de otro rol no abren reportes', async () => {
  for (const cambio of [{ rolId: 3 }, { aal: 'desconocido' }, { obligatorio: true }, { requiereVerificacion: true }, { factorVerificado: undefined }]) {
    const { api, estado } = propio(); Object.assign(estado.mfa, cambio);
    await assert.rejects(api.consultar(id(1), calendario));
    assert.equal(estado.llamadas.filter(c => c.nombre !== 'kaabmap_mfa_estado').length, 0);
  }
});

test('calendario propio recupera páginas cortas completas y nunca envía un trabajador_id', async () => {
  const { api, estado } = propio(); const datos = await api.consultar(id(1), calendario);
  assert.equal(datos.rol, 4); assert.equal(datos.filas.length, 12); assert.ok(datos.filas.every(f => f.trabajador === null));
  const lecturas = estado.llamadas.filter(c => c.nombre !== 'kaabmap_mfa_estado');
  assert.deepEqual(lecturas.map(c => c.desde), [0, 3, 6, 9]);
  for (const llamada of lecturas) {
    assert.equal(llamada.nombre, 'mis_visitas_tecnicas_calendario'); assert.equal(llamada.opciones.count, 'exact');
    assert.deepEqual(llamada.args, { p_fecha_inicio: '2026-11-01', p_fecha_fin: '2026-11-30' });
    assert.deepEqual(llamada.orden, ['fecha_programada', 'asignacion_id']);
  }
});

test('asignaciones vigentes incluyen las no programadas y omiten motivos y correcciones privadas', async () => {
  const { api, estado } = propio(); const datos = await api.consultar(id(1), vigentes);
  assert.equal(datos.filas.length, 2); assert.equal(datos.filas[0].fechaProgramada, null); assert.equal(datos.filas[0].estadoAsignacion, 'asignada');
  assert.ok(!JSON.stringify(datos).includes('PRIVADO'));
  assert.equal(filtrarVisitasReporte(datos.filas, { programacion: 'sin_fecha' }).length, 1);
  assert.equal(filtrarVisitasReporte(datos.filas, { programacion: 'con_fecha' }).length, 1);
  assert.deepEqual(estado.llamadas.find(c => c.nombre === 'mis_visitas_tecnicas_trabajador_detalle').args, {});
});

test('período de asignación se calcula en CDMX y no por fecha programada', () => {
  const q = validarConsultaVisitas({ fuente: 'asignaciones', inicio: '2026-10-31', fin: '2026-10-31' });
  const filas = normalizarAsignacionesTrabajador([asignacion(1, { fecha_programada: '2026-12-02' }), asignacion(2, { fecha_asignacion: '2026-11-01T08:00:00Z' })], q);
  assert.equal(filas.length, 1); assert.equal(filas[0].dia, '2026-10-31'); assert.equal(filas[0].fechaProgramada, '2026-12-02');
});

test('asignaciones con fecha, hora, campo o identidad incompletos no se convierten en datos válidos', () => {
  for (const cambio of [{ fecha_programada: undefined }, { hora_programada: undefined }, { hora_programada: '09:00' }, { fecha_asignacion: '2026-11-01T09:00:00' }, { localidad_nombre: undefined }, { estado_formulario: undefined }, { meliponario_id: 'invalido' }]) {
    assert.throws(() => normalizarAsignacionesTrabajador([asignacion(1, cambio)], vigentes));
  }
  assert.throws(() => normalizarAsignacionesTrabajador([asignacion(1), asignacion(1)], vigentes));
});

test('los dos tipos de reporte de visitas rechazan la fuente de otro rol antes de llamar al backend', async () => {
  const { cliente, api, estado } = propio();
  await assert.rejects(api.consultar(id(1), { fuente: 'historial', meliponario: id(22), todoHistorial: true }));
  await assert.rejects(crearReportesCoordinadorApi(cliente).consultar(id(1), vigentes));
  await assert.rejects(api.consultar(id(1), { ...calendario, fin: '2027-11-02' }));
  assert.equal(estado.llamadas.length, 0);
});

test('faltan totales, cambian páginas, hay duplicados o se trunca la respuesta: no entrega un reporte parcial', async () => {
  for (const fallo of ['sin_total', 'total_cambiante', 'duplicados', 'truncada']) {
    const { api, estado } = propio();
    if (fallo === 'sin_total') estado.exacto = false;
    estado.despues = (r, c) => {
      if (c.nombre !== 'mis_visitas_tecnicas_calendario' || !c.desde) return;
      if (fallo === 'total_cambiante') r.count++;
      if (fallo === 'duplicados') r.data = [estado.tablas[c.nombre][0]];
      if (fallo === 'truncada') r.data = [];
    };
    await assert.rejects(api.consultar(id(1), calendario), /completa|repetidos/);
  }
});

test('vacío real, permiso denegado y función ausente son resultados diferentes', async () => {
  const { api, estado } = propio(); estado.tablas.mis_visitas_tecnicas_calendario = [];
  assert.deepEqual((await api.consultar(id(1), calendario)).filas, []);
  for (const [code, mensaje] of [['42501', /acceso/], ['PGRST202', /backend/]]) { estado.error = { code }; await assert.rejects(api.consultar(id(1), calendario), mensaje); }
});

test('cancelar una lectura o cambiar de cuenta durante ella impide mostrar sus resultados', async () => {
  const { api, estado } = propio(); const controller = new AbortController(); controller.abort();
  await assert.rejects(api.consultar(id(1), calendario, { signal: controller.signal }), { name: 'AbortError' }); assert.equal(estado.llamadas.length, 0);
  estado.despues = (_, c) => { if (c.nombre === 'mis_visitas_tecnicas_calendario') estado.usuario = id(99); };
  await assert.rejects(api.consultar(id(1), calendario), /sesión cambió/);
});

test('reporte del trabajador distingue asignaciones vigentes de un historial completo y conserva el alcance elegido', async () => {
  const { api } = propio(); const datos = await api.consultar(id(1), vigentes);
  const reporte = crearReporteCoordinador({ datos, seleccion: [datos.filas[0].id], graficas: GRAFICAS_REPORTE_TRABAJADOR });
  assert.equal(reporte.rol, 4); assert.equal(reporte.resumen.visitas, 1); assert.equal(reporte.resumen.sinProgramar, 1);
  assert.match(reporte.nota, /no es un historial completo/); assert.match(reporte.criterios.find(c => c[0] === 'Trabajador')[1], /propia/);
  assert.equal(graficasVisitas(resumenVisitas(datos.filas), GRAFICAS_REPORTE_TRABAJADOR, 4)[0].id, 'tipos');
  assert.equal(columnasReporteVisitas('agenda', 4).length, 7); assert.equal(columnasReporteVisitas('asignaciones', 4).length, 8);
  assert.ok(!columnasReporteVisitas('agenda', 4).some(c => c.id === 'trabajador'));
  assert.equal(valoresVisitaReporte(datos.filas[0], 'asignaciones', 4).length, 8);
});

test('Excel y PDF del trabajador usan sus columnas, su título y las filas elegidas sin datos privados', async () => {
  const { api } = propio(); const datos = await api.consultar(id(1), vigentes);
  datos.filas[0].nombre = '=SUM(1,2)';
  const reporte = crearReporteCoordinador({ datos, incluirGraficas: false });
  const hojas = prepararExcelCoordinador(reporte);
  assert.ok(!JSON.stringify(hojas).includes('PRIVADO')); assert.ok(!JSON.stringify(hojas).includes(id(40)));
  const visitas = hojas.find(hoja => hoja.sheet === 'Visitas');
  assert.equal(visitas.data[visitas.stickyRowsCount][0].type, String); assert.equal(visitas.data[visitas.stickyRowsCount][0].value, '=SUM(1,2)');
  assert.match(nombreReporteCoordinador(reporte, 'xlsx'), /trabajador_asignaciones_filtrados_2_/);
  const excel = await crearExcelCoordinador(reporte); assert.equal(Buffer.from(await excel.arrayBuffer()).subarray(0, 2).toString(), 'PK');
  const fuente = (await readFile(new URL('../src/features/research/assets/DejaVuSans.ttf', import.meta.url))).toString('base64');
  const pdf = await crearPdfCoordinador(reporte, [], fuente); assert.match(Buffer.from(await pdf.arrayBuffer()).toString('latin1'), /^%PDF/);
});
