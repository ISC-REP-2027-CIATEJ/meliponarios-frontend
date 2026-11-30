import test from 'node:test';
import assert from 'node:assert/strict';
import { crearMapaColores, colorCategoria } from '../src/features/research/researchCharts.mjs';
import { territorioReporte } from '../src/features/research/exportarInventario.mjs';
import { leerCalendarioReporte, lunesSemana, serieSemanal, tramosCalendario } from '../src/features/visits/reportePeriodo.mjs';
import { crearActividadApi } from '../src/features/visits/reporteActividadApi.mjs';
import { graficasTecnicas, normalizarTecnicaReporte, resumenTecnico, tablasActividad } from '../src/features/visits/reporteActividadModel.mjs';
import { crearReporteCoordinador, filtrarVisitasReporte, graficasVisitas, periodoVisitas, resumenVisitas } from '../src/features/visits/reporteCoordinadorModel.mjs';
import { prepararExcelCoordinador, crearExcelCoordinador } from '../src/features/visits/exportarReporteCoordinador.mjs';
import { id } from './fixtures/reportesBackend.mjs';
import { simularActividad } from './fixtures/actividadBackend.mjs';
const consulta = { fuente: 'actividad', inicio: '2026-11-01', fin: '2026-11-30' };
const preparar = (rol = 4) => { const s = simularActividad(rol); return { ...s, api: crearActividadApi(s.cliente) }; };

test('regresión: primera visita y seguimiento tienen colores distintos en cada orden y subconjunto', () => {
  const ids = ['levantamiento_tecnico', 'seguimiento', 'correccion_datos']; const mapa = crearMapaColores(ids);
  assert.notEqual(mapa[ids[0]], mapa[ids[1]]); assert.equal(mapa.seguimiento, '#5C739C');
  assert.deepEqual(crearMapaColores([...ids].reverse()), mapa);
  assert.equal(crearMapaColores(['seguimiento']).seguimiento, mapa.seguimiento);
});
test('mapa completo resuelve colisiones de la paleta y se conserva al filtrar', () => {
  const ids = Array.from({ length: 40 }, (_, i) => 'localidad-' + i); const mapa = crearMapaColores(ids);
  assert.equal(new Set(Object.values(mapa)).size, ids.length);
  const choque = ids.find((a, i) => ids.slice(i + 1).some(b => colorCategoria(a) === colorCategoria(b)));
  assert.ok(choque); const otra = ids.find(b => b !== choque && colorCategoria(b) === colorCategoria(choque)); assert.notEqual(mapa[choque], mapa[otra]);
  const resumen = { trabajadores: [], fichas: [], tipos: [{ id: choque, nombre: choque, total: 1 }], localidades: [], semanas: [] };
  assert.equal(graficasVisitas(resumen, {}, 4, { tipos: mapa })[0].colores[choque], mapa[choque]);
});
test('territorio del PDF contiene una localidad y un municipio aunque zona y municipio coincidan', () => {
  assert.equal(territorioReporte({ localidad: 'Yaxunah', municipio: 'Yaxcabá', zonas: [{ nombre: 'Yaxcabá' }] }), 'Yaxunah, Yaxcabá');
  assert.equal(territorioReporte({ localidad: 'Valladolid', municipio: 'Valladolid', zonas: [{ nombre: 'Valladolid' }] }), 'Valladolid, Valladolid');
});
test('semanas civiles de lunes a domingo, cruces de año y filtro anual bisiesto', () => {
  assert.deepEqual(periodoVisitas('semana', '2027-01-01'), { inicio: '2026-12-28', fin: '2027-01-03' });
  assert.deepEqual(periodoVisitas('semanaAnterior', '2027-01-01'), { inicio: '2026-12-21', fin: '2026-12-27' });
  assert.deepEqual(periodoVisitas('anio', '2028-02-29'), { inicio: '2028-01-01', fin: '2028-12-31' }); assert.equal(lunesSemana('2026-11-29'), '2026-11-23');
});
test('un año se divide sin huecos ni solapamientos, respetando 63 días por RPC', () => {
  const tramos = tramosCalendario('2028-01-01', '2028-12-31'); let total = 0;
  for (const [i, t] of tramos.entries()) {
    const dias = (Date.parse(t.fin) - Date.parse(t.inicio)) / 86400000 + 1; assert.ok(dias <= 63); total += dias;
    if (i) assert.equal(Date.parse(t.inicio) - Date.parse(tramos[i - 1].fin), 86400000);
  }
  assert.equal(total, 366); assert.equal(tramos.length, 6); assert.throws(() => tramosCalendario('2028-01-01', '2029-01-01'));
});
test('lectura anual obtiene los mismos registros una sola vez y detecta cambios entre tramos', async () => {
  const { cliente, estado } = preparar(); const filas = await leerCalendarioReporte(cliente, 'mis_visitas_tecnicas_calendario', '2026-01-01', '2026-12-31');
  assert.equal(filas.length, 12); assert.ok(estado.llamadas.every(c => Date.parse(c.args.p_fecha_fin) - Date.parse(c.args.p_fecha_inicio) <= 62 * 86400000));
  estado.despues = (r, c) => { if (c.nombre.includes('calendario') && c.args.p_fecha_inicio > '2026-01-01') { r.data = [estado.cal[0]]; r.count = 1; } };
  await assert.rejects(leerCalendarioReporte(cliente, 'mis_visitas_tecnicas_calendario', '2026-01-01', '2026-12-31'), /cambiaron|incomplet/);
});
test('actividad del trabajador une calendario y vigentes sin duplicar; distingue pendientes actuales y del período', async () => {
  const { api, actor } = preparar(); const d = await api.consultar(actor, 4, consulta);
  assert.equal(d.filas.length, 14); assert.equal(new Set(d.filas.map(f => f.id)).size, 14);
  assert.equal(d.contexto.asignacionesActivas, 4); assert.equal(d.contexto.sinProgramarActuales, 3);
  assert.equal(resumenVisitas(d.filas, d.consulta).sinProgramar, 2); assert.equal(d.fichas.length, 2);
  assert.equal(d.contexto.zonas.length, 2); assert.equal(d.contexto.solicitudesPendientes, 2); assert.equal(d.contexto.solicitudesAprobadas, 3);
});
test('coordinación cuenta al mismo trabajador una vez aunque participe en dos equipos', async () => {
  const { api, actor, estado } = preparar(3); const d = await api.consultar(actor, 3, consulta);
  assert.equal(d.contexto.grupos.length, 2); assert.equal(d.contexto.trabajadores, 1); assert.equal(d.contexto.agenda.length, 4); assert.equal(d.fichas.length, 1);
  const miembros = estado.llamadas.filter(c => c.nombre === 'coord_mis_grupos_trabajadores'); assert.equal(miembros.length, 2); assert.ok(miembros.every(c => c.filtros.grupo_id));
});
test('detalle técnico mantiene cero, desconocido y respuestas, y omite revisión privada e identificadores personales', async () => {
  const { api, actor } = preparar(); const d = await api.consultar(actor, 4, consulta);
  assert.ok(!JSON.stringify(d.fichas).includes('PRIVADO')); assert.ok(!JSON.stringify(d.fichas).includes('revisor_id'));
  const especies = resumenTecnico(d.fichas); assert.equal(especies[0].cajas, 3); assert.equal(especies[0].jobones, 1);
  const f = d.fichas.find(f => f.estado === 'borrador'); assert.equal(f.especies[0].cajas, 0); assert.equal(f.especies[0].jobones, null);
  assert.ok(f.respuestas.some(([p, r]) => p.includes('Sella') && r === 'No'));
});
test('no mezcla el detalle técnico de otra asignación o de otro trabajador', () => {
  const { estado, actor } = preparar(); const ref = estado.referencias[0], detalle = structuredClone(estado.detalles[ref.visita_tecnica_id]);
  detalle.asignacion.trabajador_id = id(99); assert.throws(() => normalizarTecnicaReporte(detalle, ref, actor, 4));
  detalle.asignacion.trabajador_id = actor; detalle.visita.asignacion_id = id(99); assert.throws(() => normalizarTecnicaReporte(detalle, ref, actor, 4));
});
test('conserva observaciones técnicas del trabajador sin incorporar comentarios de revisión', () => {
  const { estado, actor } = preparar(); const ref = estado.referencias[0], detalle = structuredClone(estado.detalles[ref.visita_tecnica_id]);
  detalle.visita.observaciones_generales = 'Nido protegido del sol.';
  const ficha = normalizarTecnicaReporte(detalle, ref, actor, 4);
  assert.equal(ficha.respuestas.find(([p]) => p === 'Observaciones técnicas del trabajador')[1], 'Nido protegido del sol.');
  assert.ok(!JSON.stringify(ficha).includes('PRIVADO'));
});
test('selección múltiple conserva todas las opciones y sustituye la respuesta histórica sin duplicarla', async () => {
  const { api, actor } = preparar(); const datos = await api.consultar(actor, 4, consulta);
  for (const ficha of datos.fichas) {
    const techo = ficha.respuestas.filter(([p]) => p === 'Material del techo');
    assert.equal(techo.length, 1); assert.equal(techo[0][1], 'Lámina de aluminio; Cartón');
    assert.equal(ficha.respuestas.find(([p]) => p === 'Material para sellar la tapa')[1], 'No aplica');
  }
});
test('gráfica semanal excluye canceladas, respeta semanas parciales e incluye semanas sin visitas', async () => {
  const { api, actor } = preparar(); const d = await api.consultar(actor, 4, consulta);
  const serie = serieSemanal([...d.filas, { ...d.filas[0], estadoAsignacion: 'cancelada' }], d.consulta);
  assert.equal(serie.reduce((n, s) => n + s.total, 0), 12); assert.equal(serie.length, 6); assert.equal(serie[0].total, 0);
  const elegida = filtrarVisitasReporte(d.filas, { semana: lunesSemana(d.filas[0].fechaProgramada || d.filas.find(f => f.fechaProgramada).fechaProgramada) }); assert.ok(elegida.length > 0); assert.ok(elegida.every(f => f.fechaProgramada));
});
test('selección limita fichas y gráficas técnicas; el contexto se conserva y se etiqueta como actual', async () => {
  const { api, actor } = preparar(); const datos = await api.consultar(actor, 4, consulta); const f = datos.fichas[1];
  const r = crearReporteCoordinador({ datos, seleccion: [f.asignacionId] }); assert.equal(r.filas.length, 1); assert.equal(r.fichas.length, 1); assert.equal(r.contexto.asignacionesActivas, 4);
  assert.equal(graficasTecnicas(r.fichas)[0].filas[0].total, 0); assert.equal(graficasTecnicas(r.fichas)[1].filas[0].total, null);
  assert.match(tablasActividad(r)[0].nota, /independiente/);
});
test('Excel enriquecido incluye contexto y manejo; las hojas de datos no incluyen UUID ni comentarios privados', async () => {
  const { api, actor } = preparar(3); const datos = await api.consultar(actor, 3, consulta); const r = crearReporteCoordinador({ datos, incluirGraficas: false });
  const hojas = prepararExcelCoordinador(r); assert.ok(hojas.some(h => h.sheet === 'Equipos')); assert.ok(hojas.some(h => h.sheet === 'Manejo técnico')); assert.ok(hojas.some(h => h.sheet === 'Agenda territorial'));
  assert.ok(!JSON.stringify(hojas).includes('PRIVADO')); assert.ok(!JSON.stringify(hojas).includes('20000000-0000-4000-8000-'));
  assert.ok((await crearExcelCoordinador(r)).size > 4000);
});
test('contexto vacío válido permite un informe sin visitas y no convierte errores en ceros', async () => {
  const { api, actor, estado } = preparar(); estado.cal = []; estado.propias = []; estado.referencias = [];
  const datos = await api.consultar(actor, 4, consulta); assert.equal(crearReporteCoordinador({ datos }).filas.length, 0);
  estado.error = { code: '42501' }; await assert.rejects(api.consultar(actor, 4, consulta), /acceso/);
});
test('un contexto parcial, sin total o con rol cambiado no se exporta', async () => {
  for (const fallo of ['rol', 'total', 'truncada']) {
    const { api, actor, estado } = preparar(); estado.despues = (r, c) => { if (c.nombre !== 'km_campo_bandeja') return; if (fallo === 'rol') r.data.rol_id = 5; if (fallo === 'total') delete r.data.total; if (fallo === 'truncada') r.data.solicitudes.pop(); };
    await assert.rejects(api.consultar(actor, 4, consulta), /incompleto/);
  }
});
test('actividad respeta MFA, sesión cambiada y abortos antes de entregar un reporte', async () => {
  const { api, actor, estado } = preparar(); const controller = new AbortController(); controller.abort();
  await assert.rejects(api.consultar(actor, 4, consulta, { signal: controller.signal }), { name: 'AbortError' }); assert.equal(estado.llamadas.length, 0);
  estado.mfa.factorVerificado = true; estado.mfa.requiereVerificacion = true; await assert.rejects(api.consultar(actor, 4, consulta), /dos pasos/);
  estado.mfa.factorVerificado = false; estado.mfa.requiereVerificacion = false; estado.despues = (_, c) => { if (c.nombre === 'obtener_formulario_tecnico') estado.usuario = id(99); };
  await assert.rejects(api.consultar(actor, 4, consulta), /sesión cambió/);
});
test('el historial sin campos de programación muestra dato desconocido y no una serie semanal de ceros', () => {
  const resumen = resumenVisitas([{ id: id(80), meliponarioId: id(1000), fecha: '2026-11-01T17:00:00Z', estadoFicha: null, estadoAsignacion: 'cancelada' }], { fuente: 'historial', inicio: '2026-11-01', fin: '2026-11-30' });
  assert.equal(resumen.programadas, null); assert.equal(resumen.sinProgramar, null); assert.equal(resumen.porCapturar, 0); assert.deepEqual(resumen.semanas, []);
  assert.ok(!graficasVisitas(resumen).some(g => g.id === 'semanas'));
});
