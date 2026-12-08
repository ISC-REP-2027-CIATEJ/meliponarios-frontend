import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';
import { crearReportesCoordinadorApi } from '../src/features/visits/reporteCoordinadorApi.mjs';
import {
  crearReporteCoordinador, FILTROS_REPORTE_VISITAS, filtrarVisitasReporte, graficasVisitas,
  normalizarVisitasReporte, opcionesFiltrosVisitas, periodoVisitas, resumenVisitas,
  SIN_DATO, validarConsultaVisitas, columnasReporteVisitas, valoresVisitaReporte,
} from '../src/features/visits/reporteCoordinadorModel.mjs';
import { prepararExcelCoordinador, crearExcelCoordinador, crearPdfCoordinador, nombreReporteCoordinador, exportarReporteCoordinador } from '../src/features/visits/exportarReporteCoordinador.mjs';

const id = n => '10000000-0000-4000-8000-' + String(n).padStart(12, '0');
const consulta = validarConsultaVisitas({ fuente: 'agenda', inicio: '2026-11-01', fin: '2026-11-30' });
const visita = (n, cambios = {}) => ({ asignacion_id: id(n), meliponario_id: id(100 + n % 2), nombre_meliponario: 'Meliponario ' + n % 2,
  localidad_nombre: 'Valladolid', trabajador_nombre: n % 2 ? 'Ana Pérez' : 'Luis Martín', fecha_programada: '2026-11-20', hora_programada: null,
  tipo_visita: 'seguimiento', estado_asignacion: 'asignada', estado_formulario: n % 2 ? 'enviada' : 'aprobada', ...cambios });
const historial = (n, cambios = {}) => ({ asignacion_id: id(n), trabajador_nombre: 'Ana Pérez', tipo_visita: 'levantamiento_tecnico',
  estado_asignacion: 'asignada', estado_formulario: 'aprobada', fecha_asignacion: '2026-11-01T02:00:00+00:00', fecha_envio: null, fecha_aprobacion: null, ...cambios });
const registro = { id: id(100), nombre: 'Las flores', localidad: 'Valladolid' };
const dataset = () => ({ actor: id(1), consulta, fechaConsulta: '2026-11-28T22:00:00Z', meliponario: null, filas: normalizarVisitasReporte(Array.from({ length: 12 }, (_, i) => visita(i + 10)), consulta) });

test('los totales exportados concuerdan con el número de visitas y de meliponarios por separado', () => {
  const datos = dataset();
  const original = crearReporteCoordinador({ datos, filtros: FILTROS_REPORTE_VISITAS });
  for (const [cantidad, esperado] of [[0, '0 visitas · 0 meliponarios'], [1, '1 visita · 1 meliponario'], [2, '2 visitas · 2 meliponarios']]) {
    const filas = original.filas.slice(0, cantidad);
    for (const rol of [3, 4]) {
      const hojas = prepararExcelCoordinador({ ...original, rol, filas, resumen: resumenVisitas(filas) });
      assert.equal(hojas.find(hoja => hoja.sheet === 'Visitas').data.at(-1)[0].value, 'TOTAL DEL ALCANCE · ' + esperado);
    }
  }
});
function simular() {
  const estado = { rol: 3, activo: true, usuario: id(1), perfil: id(1), llamadas: [], limite: 3, exacto: true,
    tablas: { coord_calendario_visitas_tecnicas: Array.from({ length: 12 }, (_, i) => visita(i + 10)),
      coord_agenda_visitas_tecnicas: [{ meliponario_id: registro.id, nombre: registro.nombre, localidad: registro.localidad }],
      coord_historial_visitas_tecnicas: [historial(45), historial(46)] } };
  const cliente = {
    auth: { getUser: async () => ({ data: { user: { id: estado.usuario } } }) },
    from(tabla) { assert.equal(tabla, 'perfiles'); return { select(columnas) { assert.equal(columnas, 'id,rol_id,activo'); return this; }, eq(campo, valor) { assert.equal(campo, 'id'); assert.equal(valor, id(1)); return this; }, maybeSingle: async () => ({ data: { id: estado.perfil, rol_id: estado.rol, activo: estado.activo } }) }; },
    rpc(nombre, args, opciones) {
      const llamada = { nombre, args, opciones, orden: [], desde: 0, hasta: 99 }; estado.llamadas.push(llamada);
      const consulta = { order(campo, opciones) { llamada.orden.push([campo, opciones]); return this; }, range(desde, hasta) { llamada.desde = desde; llamada.hasta = hasta; return this; }, abortSignal(signal) { llamada.signal = signal; return this; },
        then(ok, fallo) {
          const todas = estado.tablas[nombre] || [];
          const respuesta = { data: todas.slice(llamada.desde, llamada.desde + estado.limite), count: estado.exacto ? todas.length : null, error: estado.error || null };
          if (estado.responder) estado.responder(respuesta, llamada);
          if (estado.cambiarSesion) estado.usuario = id(999);
          return Promise.resolve(respuesta).then(ok, fallo);
        } };
      return consulta;
    },
  };
  return { estado, api: crearReportesCoordinadorApi(cliente) };
}

test('períodos civiles, año anterior, bisiesto y máximo de un año en reportes', () => {
  assert.deepEqual(periodoVisitas('anterior', '2026-01-12'), { inicio: '2025-12-01', fin: '2025-12-31' });
  assert.deepEqual(periodoVisitas('mes', '2028-02-12'), { inicio: '2028-02-01', fin: '2028-02-29' });
  assert.deepEqual(periodoVisitas('30dias', '2026-01-05'), { inicio: '2025-12-07', fin: '2026-01-05' });
  assert.doesNotThrow(() => validarConsultaVisitas({ fuente: 'agenda', inicio: '2026-11-01', fin: '2027-01-02' }));
  assert.doesNotThrow(() => validarConsultaVisitas({ fuente: 'agenda', inicio: '2028-01-01', fin: '2028-12-31' }));
  for (const fechas of [{ inicio: '2026-11-01', fin: '2027-11-02' }, { inicio: '2026-02-30', fin: '2026-03-05' }, { inicio: '2026-11-04', fin: '2026-11-01' }]) assert.throws(() => validarConsultaVisitas({ fuente: 'agenda', ...fechas }));
});
test('historial usa fecha de asignación en México y conserva cada visita aunque repita meliponario', () => {
  const q = validarConsultaVisitas({ fuente: 'historial', meliponario: registro.id, inicio: '2026-10-31', fin: '2026-10-31' });
  const filas = normalizarVisitasReporte([historial(30), historial(31, { fecha_asignacion: '2026-11-01T08:00:00Z' })], q, registro);
  assert.equal(filas.length, 1); assert.equal(filas[0].dia, '2026-10-31');
  const todas = normalizarVisitasReporte([historial(30), historial(31)], validarConsultaVisitas({ ...q, todoHistorial: true }), registro);
  assert.equal(todas.length, 2); assert.equal(resumenVisitas(todas).meliponarios, 1);
});
test('datos incompletos, fechas sin zona horaria, horas inválidas y asignaciones repetidas se rechazan', () => {
  for (const cambios of [{ trabajador_nombre: undefined }, { estado_formulario: undefined }, { hora_programada: '25:00' }, { fecha_programada: null }, { fecha_programada: '2026-12-01' }, { meliponario_id: 'incorrecto' }]) assert.throws(() => normalizarVisitasReporte([visita(2, cambios)], consulta), /incompleta/);
  assert.throws(() => normalizarVisitasReporte([visita(2), visita(2)], consulta), /repetidas/);
  const q = validarConsultaVisitas({ fuente: 'historial', meliponario: registro.id, todoHistorial: true });
  assert.throws(() => normalizarVisitasReporte([historial(2, { fecha_asignacion: '2026-11-01T08:00:00' })], q, registro));
  assert.throws(() => normalizarVisitasReporte([historial(2, { fecha_envio: 'fecha incorrecta' })], q, registro));
});
test('filtros combinados, búsqueda sin acentos y agrupación por nombre sin inventar personas únicas', () => {
  const datos = dataset();
  assert.equal(filtrarVisitasReporte(datos.filas, { ...FILTROS_REPORTE_VISITAS, trabajador: 'Ana Pérez', ficha: 'enviada', busqueda: 'vallaDOLID' }).length, 6);
  assert.equal(filtrarVisitasReporte(datos.filas, { ...FILTROS_REPORTE_VISITAS, busqueda: 'perez' }).length, 6);
  const filas = normalizarVisitasReporte([visita(2, { trabajador_nombre: null, estado_formulario: null }), visita(3, { trabajador_nombre: 'Ana Pérez' }), visita(4, { trabajador_nombre: 'Ana Pérez' })], consulta);
  assert.equal(opcionesFiltrosVisitas(filas).fichas.find(o => o.id === SIN_DATO).nombre, 'Sin ficha registrada');
  assert.equal(filtrarVisitasReporte(filas, { ...FILTROS_REPORTE_VISITAS, trabajador: SIN_DATO }).length, 1);
  const resumen = resumenVisitas(filas);
  assert.equal(resumen.trabajadores.find(f => f.nombre === 'Ana Pérez').total, 2);
  assert.equal(resumen.fichas.reduce((n, f) => n + f.total, 0), 3);
  assert.equal(resumen.trabajadoresUnicos, undefined);
});
test('reporte selecciona solo las visitas filtradas y mantiene una copia inmutable de cifras y gráficas', () => {
  const datos = dataset(), graficas = { trabajadores: 'vertical', fichas: 'pastel' };
  const reporte = crearReporteCoordinador({ datos, seleccion: [datos.filas[0].id, datos.filas[1].id], graficas });
  assert.equal(reporte.alcance, 'seleccionados'); assert.equal(reporte.resumen.visitas, 2); assert.equal(reporte.resumen.meliponarios, 2);
  assert.equal(reporte.resumen.aprobadas, 1); assert.equal(reporte.resumen.enviadas, 1);
  datos.filas[0].nombre = 'Cambio posterior'; graficas.fichas = 'tabla';
  assert.notEqual(reporte.filas[0].nombre, 'Cambio posterior'); assert.equal(reporte.graficas.fichas, 'pastel');
  assert.throws(() => { reporte.filas[0].nombre = 'Cambiar'; }, TypeError);
  assert.equal(crearReporteCoordinador({ datos, alcance: 'filtrados', seleccion: [datos.filas[0].id] }).filas.length, 12);
  assert.equal(crearReporteCoordinador({ datos, seleccion: datos.filas.map(f => f.id), filtros: { ...FILTROS_REPORTE_VISITAS, trabajador: 'Ana Pérez' } }).filas.length, 6);
});
test('no exporta cero resultados ni una selección ajena y conserva el diseño elegido', () => {
  const datos = dataset();
  assert.throws(() => crearReporteCoordinador({ datos, seleccion: [id(999)] }), /No hay visitas/);
  assert.throws(() => crearReporteCoordinador({ datos: { ...datos, filas: [] } }), /No hay visitas/);
  assert.throws(() => graficasVisitas(resumenVisitas(datos.filas), { trabajadores: 'inexistente' }));
  const graf = graficasVisitas(resumenVisitas(datos.filas));
  assert.equal(graf[1].etiquetaCentro, 'visitas');
  assert.match(graf[0].nota, /mismo nombre/);
  assert.equal(columnasReporteVisitas('agenda').length, 8); assert.equal(columnasReporteVisitas('historial').length, 9);
});
test('el reporte omite identificadores, teléfonos y comentarios de las tablas exportables', () => {
  const filas = normalizarVisitasReporte([visita(20, { motivo_asignacion: 'COMENTARIO_PRIVADO', correo: 'PRIVADO', telefono: '9999999999' })], consulta);
  assert.ok(!JSON.stringify(filas).includes('PRIVADO'));
  const reporte = crearReporteCoordinador({ datos: { ...dataset(), filas } });
  const hojas = prepararExcelCoordinador(reporte);
  assert.ok(!JSON.stringify(hojas).includes(id(20))); assert.ok(!JSON.stringify(hojas).includes('9999999999'));
  assert.equal(valoresVisitaReporte(filas[0], 'agenda').length, 8);
});
test('API consulta todas las páginas aunque el servidor entregue menos de las solicitadas', async () => {
  const { estado, api } = simular();
  const datos = await api.consultar(id(1), consulta);
  assert.equal(datos.filas.length, 12); assert.equal(resumenVisitas(datos.filas).meliponarios, 2);
  assert.deepEqual(estado.llamadas.map(c => c.desde), [0, 3, 6, 9]);
  assert.ok(estado.llamadas.every(c => c.opciones.count === 'exact'));
  assert.deepEqual(estado.llamadas[0].args, { p_fecha_inicio: '2026-11-01', p_fecha_fin: '2026-11-30' });
  assert.deepEqual(estado.llamadas[0].orden.map(o => o[0]), ['fecha_programada', 'asignacion_id']);
});
test('sin sesión, con otro rol, perfil inactivo o sesión cambiada no se devuelven registros', async () => {
  for (const cambios of [{ rol: 1 }, { rol: 2 }, { rol: 4 }, { rol: 5 }, { activo: false }, { usuario: id(999) }, { perfil: id(999) }]) {
    const { estado, api } = simular(); Object.assign(estado, cambios);
    await assert.rejects(api.consultar(id(1), consulta)); assert.equal(estado.llamadas.length, 0);
  }
  const { estado, api } = simular(); estado.cambiarSesion = true;
  await assert.rejects(api.consultar(id(1), consulta), /sesión cambió/);
});
test('un conteo ausente, duplicados, respuesta truncada o total cambiante nunca produce un reporte parcial', async () => {
  for (const tipo of ['ausente', 'duplicada', 'truncada', 'cambio']) {
    const { estado, api } = simular();
    if (tipo === 'ausente') estado.exacto = false;
    if (tipo === 'duplicada') estado.responder = r => { r.data = [visita(10)]; };
    if (tipo === 'truncada') estado.responder = (r, c) => { if (c.desde) r.data = []; };
    if (tipo === 'cambio') estado.responder = (r, c) => { if (c.desde) r.count += 1; };
    await assert.rejects(api.consultar(id(1), consulta), /complet|cambia|repetidos/);
  }
});
test('vacío válido es distinto de error de permisos o función no desplegada', async () => {
  const { estado, api } = simular(); estado.tablas.coord_calendario_visitas_tecnicas = [];
  assert.deepEqual((await api.consultar(id(1), consulta)).filas, []);
  for (const [code, mensaje] of [['42501', /acceso/], ['PGRST202', /backend/], ['500', /consulta/]]) {
    estado.error = { code }; await assert.rejects(api.consultar(id(1), consulta), mensaje);
  }
});
test('historial comprueba el meliponario en el catálogo territorial y usa solo RPC confirmadas', async () => {
  const { estado, api } = simular();
  const entrada = { fuente: 'historial', meliponario: registro.id, todoHistorial: true };
  assert.equal((await api.consultar(id(1), entrada)).filas.length, 2);
  assert.deepEqual(estado.llamadas.map(c => c.nombre), ['coord_agenda_visitas_tecnicas', 'coord_historial_visitas_tecnicas']);
  assert.deepEqual(estado.llamadas[1].args, { p_meliponario_id: registro.id });
  estado.llamadas = [];
  await assert.rejects(api.consultar(id(1), { ...entrada, meliponario: id(999) }), /ya no aparece/);
  assert.ok(!estado.llamadas.some(c => c.nombre === 'coord_historial_visitas_tecnicas'));
});
test('fechas inválidas y consulta abortada no llaman RPC; una cancelación durante la lectura descarta sus datos', async () => {
  const { estado, api } = simular(), controller = new AbortController(); controller.abort();
  await assert.rejects(api.consultar(id(1), consulta, { signal: controller.signal }), { name: 'AbortError' });
  await assert.rejects(api.consultar(id(1), { ...consulta, fin: '2026-10-01' })); assert.equal(estado.llamadas.length, 0);
  const otro = new AbortController(); estado.responder = () => otro.abort();
  await assert.rejects(api.consultar(id(1), consulta, { signal: otro.signal }), { name: 'AbortError' });
});
test('Excel usa texto explícito para nombres que parecen fórmulas y números para totales', async () => {
  const datos = dataset(); datos.filas[0].nombre = '=HYPERLINK("https://example.invalid")';
  const reporte = crearReporteCoordinador({ datos, seleccion: [datos.filas[0].id], incluirGraficas: false });
  const hojas = prepararExcelCoordinador(reporte);
  const visitas = hojas.find(hoja => hoja.sheet === 'Visitas');
  assert.equal(visitas.data[visitas.stickyRowsCount][0].type, String); assert.match(visitas.data[visitas.stickyRowsCount][0].value, /^=/);
  const [ , total ] = hojas.find(hoja => hoja.sheet === 'Resumen').data.find(fila => fila[0]?.value === 'Visitas del alcance');
  assert.equal(total.type, Number); assert.equal(total.value, 1);
  const blob = await crearExcelCoordinador(reporte); assert.ok(blob.size > 3000);
  const bytes = new Uint8Array(await blob.arrayBuffer()); assert.deepEqual([...bytes.slice(0, 2)], [80, 75]);
  assert.match(nombreReporteCoordinador(reporte, 'xlsx'), /agenda_seleccionados_1_\d+\.xlsx$/);
});
test('PDF incorpora tipografía Unicode y admite varias páginas de visitas', async () => {
  const datos = dataset(); datos.filas = Array.from({ length: 65 }, (_, i) => ({ ...datos.filas[i % 12], id: id(2000 + i), nombre: 'Meliponario con acentos y ñ ' + i }));
  const fuente = (await readFile(new URL('../src/features/research/assets/DejaVuSans.ttf', import.meta.url))).toString('base64');
  const blob = await crearPdfCoordinador(crearReporteCoordinador({ datos, incluirGraficas: false }), [], fuente);
  const texto = Buffer.from(await blob.arrayBuffer()).toString('latin1');
  assert.match(texto, /^%PDF/); assert.match(texto, /FontFile2/); assert.match(texto, /\/Count [3-9]/);
});
test('exportación vuelve a validar sesión antes de descargar y bloquea una cuenta que cambió', async () => {
  const reporte = crearReporteCoordinador({ datos: dataset(), incluirGraficas: false });
  let llamadas = 0, clics = 0;
  const documento = globalThis.document;
  globalThis.document = { createElement: () => ({ click() { clics += 1; }, remove() {} }), body: { append() {} } };
  try {
    await assert.rejects(exportarReporteCoordinador(reporte, 'xlsx', async () => { llamadas += 1; if (llamadas === 2) throw new Error('La sesión cambió'); }), /sesión cambió/);
    assert.equal(llamadas, 2); assert.equal(clics, 0);
    llamadas = 0;
    await assert.rejects(exportarReporteCoordinador(reporte, 'xlsx', async () => { llamadas += 1; throw new Error('Sin acceso'); }), /Sin acceso/);
    assert.equal(llamadas, 1); assert.equal(clics, 0);
  } finally { globalThis.document = documento; }
});
test('el SDK real envía count exacto y conserva la paginación completa en las RPC', async () => {
  const llamadas = [], todas = Array.from({ length: 12 }, (_, i) => visita(100 + i));
  const cliente = createClient('https://qa.invalid', 'clave-publica-de-prueba', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async (input, opciones) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith('/perfiles')) return new Response(JSON.stringify({ id: id(1), rol_id: 3, activo: true }), { headers: { 'Content-Type': 'application/json' } });
      const desde = Number(url.searchParams.get('offset') || 0), filas = todas.slice(desde, desde + 5);
      llamadas.push({ url, opciones });
      return new Response(JSON.stringify(filas), { status: 206, headers: { 'Content-Type': 'application/json', 'Content-Range': `${desde}-${desde + filas.length - 1}/${todas.length}` } });
    } },
  });
  cliente.auth.getUser = async () => ({ data: { user: { id: id(1) } } });
  const datos = await crearReportesCoordinadorApi(cliente).consultar(id(1), consulta);
  assert.equal(datos.filas.length, 12);
  assert.deepEqual(llamadas.map(c => Number(c.url.searchParams.get('offset'))), [0, 5, 10]);
  for (const { url, opciones } of llamadas) {
    assert.equal(url.pathname, '/rest/v1/rpc/coord_calendario_visitas_tecnicas');
    assert.match(new Headers(opciones.headers).get('Prefer'), /count=exact/);
    assert.deepEqual(JSON.parse(opciones.body), { p_fecha_inicio: '2026-11-01', p_fecha_fin: '2026-11-30' });
  }
});
