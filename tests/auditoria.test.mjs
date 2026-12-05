import test from 'node:test';
import assert from 'node:assert/strict';
import { argumentosAuditoria, cambiosEvento, idEvento, inicioDiaMexico, normalizarEventosAuditoria,
  normalizarExportacionAuditoria, normalizarPaginaAuditoria, periodoAuditoria, validarFiltrosAuditoria,
  valorCambio } from '../src/features/audit/auditModel.mjs';
import { crearAuditoriaApi } from '../src/features/audit/auditApi.mjs';
import { crearArchivoAuditoria, descargarAuditoria,
  hojasAuditoria } from '../src/features/audit/exportarAuditoria.mjs';
import { actorAuditoria, eventoAuditoria, exportacionAuditoria, filtrosAuditoria,
  personaAuditoria } from './fixtures/auditoria.mjs';

test('períodos: semana completa, febrero bisiesto y año; día final incluido en CDMX', () => {
  assert.deepEqual(periodoAuditoria('semana', '2026-12-06'), { inicio: '2026-11-30', fin: '2026-12-06' });
  assert.deepEqual(periodoAuditoria('mes', '2024-02-19'), { inicio: '2024-02-01', fin: '2024-02-29' });
  assert.deepEqual(periodoAuditoria('ano', '2026-12-03'), { inicio: '2026-01-01', fin: '2026-12-31' });
  assert.equal(inicioDiaMexico('2026-12-03'), '2026-12-03T06:00:00.000Z');
  assert.equal(inicioDiaMexico('2021-07-01'), '2021-07-01T05:00:00.000Z');
  assert.equal(argumentosAuditoria(filtrosAuditoria).p_hasta, '2027-01-01T06:00:00.000Z');
  assert.throws(() => validarFiltrosAuditoria({ ...filtrosAuditoria, inicio: '2026-02-30' }));
  assert.throws(() => validarFiltrosAuditoria({ ...filtrosAuditoria, fin: '2026-11-30' }));
});

test('los filtros de responsable y tipo se envían al servidor sin pedir identificadores visibles', () => {
  assert.deepEqual(argumentosAuditoria({ ...filtrosAuditoria, tabla: 'perfiles', actorId: personaAuditoria, accion: 'rol_cambiado' }), {
    p_tabla: 'perfiles', p_registro_id: null, p_meliponario_id: null, p_actor_id: personaAuditoria,
    p_accion: 'rol_cambiado', p_desde: '2026-12-01T06:00:00.000Z', p_hasta: '2027-01-01T06:00:00.000Z',
  });
  assert.throws(() => argumentosAuditoria({ ...filtrosAuditoria, actorId: 'nombre-escrito-como-id' }));
});

test('paginación: cursor bigint sin pérdida y rechazo de páginas duplicadas o ajenas al período', () => {
  assert.equal(idEvento('9007199254740993'), '9007199254740993');
  assert.throws(() => idEvento(Number('9007199254740993')));
  const pagina = normalizarPaginaAuditoria({ eventos: [eventoAuditoria()], siguiente_antes_de_id: 125 }, filtrosAuditoria);
  assert.equal(pagina.siguiente, '125');
  assert.throws(() => normalizarPaginaAuditoria({ eventos: [eventoAuditoria()], siguiente_antes_de_id: 126 }, filtrosAuditoria));
  assert.throws(() => normalizarPaginaAuditoria({ eventos: [eventoAuditoria()], siguiente_antes_de_id: 125 }, filtrosAuditoria, '125'));
  assert.throws(() => normalizarEventosAuditoria([eventoAuditoria(), eventoAuditoria()], filtrosAuditoria));
  assert.throws(() => normalizarEventosAuditoria([eventoAuditoria({ ocurrido_en: '2027-01-01T00:00:00-06:00' })], filtrosAuditoria));
  assert.throws(() => normalizarEventosAuditoria([eventoAuditoria()], { ...filtrosAuditoria, actorId: actorAuditoria }));
});

test('detalle: se conservan nombres y enmascaramiento del backend; vacío y no aplica son distintos', () => {
  const evento = normalizarEventosAuditoria([eventoAuditoria({ cambios_legibles: [
    { campo: 'telefono', etiqueta: 'Teléfono', anterior: '******1234', nuevo: '******9876' },
    { campo: 'activo', etiqueta: 'Activo', anterior: false, nuevo: true },
    { campo: 'nombre', etiqueta: 'Nombre', nuevo: null },
  ] })], filtrosAuditoria)[0];
  const cambios = cambiosEvento(evento);
  assert.equal(cambios[0].anterior, '******1234');
  assert.equal(valorCambio(cambios[1].anterior), 'No');
  assert.equal(valorCambio(cambios[2].nuevo, cambios[2].tieneNuevo), '(vacío)');
  assert.equal(valorCambio(cambios[2].anterior, cambios[2].tieneAnterior), 'No aplica');
  assert.equal(cambiosEvento({ cambios: { anterior: { activo: true } } })[0].tieneNuevo, false);
});

test('exportación: valida conteos y marca un archivo parcial; rechaza cambios incompletos', () => {
  const parcial = normalizarExportacionAuditoria(exportacionAuditoria({
    eventos_coincidentes: 10001, truncado: true, maximo: 1,
  }), filtrosAuditoria, 'pdf');
  assert.equal(parcial.total, 10001); assert.equal(parcial.truncado, true);
  assert.throws(() => normalizarExportacionAuditoria(exportacionAuditoria({
    eventos_exportados: 2,
  }), filtrosAuditoria, 'pdf'));
  assert.throws(() => normalizarExportacionAuditoria(exportacionAuditoria({
    eventos_coincidentes: 10001,
  }), filtrosAuditoria, 'pdf'));
  assert.throws(() => normalizarExportacionAuditoria(exportacionAuditoria(), filtrosAuditoria, 'xlsx'));
});

test('reporte compacto: conserva seis columnas y elimina identificadores y metadatos repetidos', () => {
  const reporte = normalizarExportacionAuditoria(exportacionAuditoria(), filtrosAuditoria, 'pdf');
  const hojas = hojasAuditoria(reporte);
  const bitacora = hojas.find(hoja => hoja.sheet === 'Bitácora');
  const encabezado = bitacora.data[bitacora.stickyRowsCount - 1];
  assert.equal(encabezado.length, 6);
  assert.deepEqual(encabezado.map(celda => celda.value),
    ['Fecha y hora (CDMX)', 'Responsable', 'Acción', 'Registro', 'Origen', 'Detalle']);
  const texto = hojas.flatMap(hoja => hoja.data.flat().map(celda => celda?.value || '')).join('\n');
  assert(texto.includes('Persona de prueba'));
  assert(texto.includes('Trabajador de campo'));
  assert(!texto.includes(reporte.exportacionId));
  assert(!texto.includes(reporte.eventos[0].registro_id));
  assert(!texto.includes('Valores anteriores'));
});

test('Excel real: texto tipado sin fórmulas y archivo compatible con la dependencia instalada', async () => {
  const reporte = normalizarExportacionAuditoria(exportacionAuditoria({
    formato: 'xlsx', eventos: [eventoAuditoria({ actor_nombre: '=SUM(1,2)' })],
  }), filtrosAuditoria, 'xlsx');
  const hojas = hojasAuditoria(reporte);
  const bitacora = hojas.find(hoja => hoja.sheet === 'Bitácora');
  const celda = bitacora.data[bitacora.stickyRowsCount][1];
  assert.equal(celda.type, String); assert(celda.value.startsWith('=SUM(1,2)'));
  const archivo = await crearArchivoAuditoria(reporte);
  const bytes = new Uint8Array(await archivo.arrayBuffer());
  assert.equal(bytes[0], 0x50); assert.equal(bytes[1], 0x4b);
  assert(archivo.size > 1000);
});

function clienteSimulado({ mfa = {}, alConsultar } = {}) {
  const llamadas = [];
  let usuario = actorAuditoria;
  const cliente = {
    auth: { getUser: async () => ({ data: { user: { id: usuario } }, error: null }) },
    rpc(nombre, args) {
      llamadas.push({ nombre, args });
      if (nombre === 'kaabmap_mfa_estado') return Promise.resolve({ data: { rolId: 1, obligatorio: true,
        factorVerificado: true, requiereVerificacion: false, aal: 'aal2', ...mfa }, error: null });
      if (alConsultar) alConsultar(() => { usuario = personaAuditoria; });
      const respuesta = nombre === 'admin_exportar_bitacora' ? { ...exportacionAuditoria(), formato: args.p_formato }
        : { eventos: [eventoAuditoria()], siguiente_antes_de_id: null };
      const promesa = Promise.resolve({ data: respuesta, error: null });
      promesa.abortSignal = () => promesa;
      promesa.retry = () => promesa;
      return promesa;
    },
    from() { throw new Error('No se debe consultar una tabla privada al leer la bitácora.'); },
  };
  return { cliente, llamadas };
}

test('permisos: sin MFA completo no se envía ninguna consulta ni exportación de bitácora', async () => {
  const { cliente, llamadas } = clienteSimulado({ mfa: { aal: 'aal1', requiereVerificacion: true } });
  const api = crearAuditoriaApi(cliente);
  await assert.rejects(api.consultar(actorAuditoria, filtrosAuditoria), /dos pasos/);
  await assert.rejects(api.exportar(actorAuditoria, filtrosAuditoria, 'pdf'), /dos pasos/);
  await assert.rejects(api.personas(actorAuditoria), /dos pasos/);
  assert(llamadas.every(llamada => llamada.nombre === 'kaabmap_mfa_estado'));
});

test('cambio de cuenta durante una respuesta: no entrega datos consultados con la cuenta anterior', async () => {
  const { cliente } = clienteSimulado({ alConsultar: cambiar => cambiar() });
  await assert.rejects(crearAuditoriaApi(cliente).consultar(actorAuditoria, filtrosAuditoria), /sesión cambió/);
});

test('cancelación: una consulta abortada no inicia peticiones y un exportar no lleva el cursor de pantalla', async () => {
  const { cliente, llamadas } = clienteSimulado();
  const api = crearAuditoriaApi(cliente), control = new AbortController();
  control.abort();
  await assert.rejects(api.consultar(actorAuditoria, filtrosAuditoria, { signal: control.signal }), { name: 'AbortError' });
  assert.equal(llamadas.length, 0);
  await api.consultar(actorAuditoria, filtrosAuditoria, { antesDeId: '200' });
  await api.exportar(actorAuditoria, filtrosAuditoria, 'pdf');
  const lectura = llamadas.find(llamada => llamada.nombre === 'admin_consultar_bitacora');
  const descarga = llamadas.find(llamada => llamada.nombre === 'admin_exportar_bitacora');
  assert.equal(lectura.args.p_antes_de_id, '200'); assert.equal(lectura.args.p_limite, 50);
  assert(!Object.hasOwn(descarga.args, 'p_antes_de_id')); assert(!Object.hasOwn(descarga.args, 'p_limite'));
  for (const campo of Object.keys(argumentosAuditoria(filtrosAuditoria))) assert.equal(descarga.args[campo], lectura.args[campo]);
});

test('se vuelve a comprobar el acceso antes de ofrecer el archivo al navegador', async () => {
  let comprobaciones = 0;
  const reporte = normalizarExportacionAuditoria(exportacionAuditoria({ formato: 'xlsx' }), filtrosAuditoria, 'xlsx');
  await assert.rejects(descargarAuditoria(reporte, async () => {
    comprobaciones++;
    if (comprobaciones === 2) throw new Error('El acceso de la cuenta cambió.');
  }), /acceso de la cuenta cambió/);
  assert.equal(comprobaciones, 2);
});
