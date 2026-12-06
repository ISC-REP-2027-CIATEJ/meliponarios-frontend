import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { crearComplementosVisitaApi } from '../src/features/technicalAssignments/complementosVisitaApi.mjs';
import { normalizarEvidencias, normalizarFichaVisita, normalizarHistorialVisitas, normalizarMonitoreo, tiposPermitidos, urlEvidenciaSegura } from '../src/features/technicalAssignments/complementosVisitaModel.mjs';
import { crearFlujoVisitas } from '../src/features/technicalAssignments/visitWorkflow.mjs';
import { clienteVisitasEjemplo, coordinadorEjemplo, trabajadorEjemplo, meliponarioEjemplo, fichaEjemplo, filaEjemplo, fotosEjemplo, historialEjemplo, idVisitaEjemplo, monitoreoEjemplo } from './fixtures/visitasMonitoreo.mjs';

const origen = 'https://almacenamiento.kaabmap.test';
function entorno(opciones) {
  const e = clienteVisitasEjemplo(opciones);
  return { ...e, api: crearComplementosVisitaApi(e.cliente, { origenAlmacenamiento: origen, ahora: () => 1000 }) };
}
const entrada = (n = 1, rol = 3) => ({ actor: rol === 3 ? coordinadorEjemplo : trabajadorEjemplo, rol,
  visita: fichaEjemplo(n).visita.id, asignacion: fichaEjemplo(n).asignacion.id, meliponario: meliponarioEjemplo });

test('ficha, monitoreo y fotografías corresponden a una sola visita; firmas privadas de dos minutos', async () => {
  const e = entorno(), d = await e.api.consultar(entrada());
  assert.equal(d.completa, true);
  assert.equal(d.ficha.visita.id, entrada().visita);
  assert.equal(d.respuestas.length, 2);
  assert.match(d.monitoreo.data.plagas_problemas, /hormigas/);
  assert.equal(d.evidencias.data.venceEn, 121000);
  assert.equal(d.evidencias.data.items.length, 2);
  assert.deepEqual(e.llamadas.filter(c => c.nombre === 'firmar').map(c => c.segundos), [120]);
  assert(e.llamadas.filter(c => c.nombre.startsWith('obtener_') || c.nombre.startsWith('listar_')).every(c => c.args.p_visita_tecnica_id === entrada().visita));
});

test('un seguimiento conserva distintos identificadores, inventario, monitoreo y rutas de imágenes', async () => {
  const e = entorno(), primera = await e.api.consultar(entrada(1)), siguiente = await e.api.consultar(entrada(2));
  assert.notEqual(primera.ficha.visita.id, siguiente.ficha.visita.id);
  assert.equal(primera.ficha.especies[0].cantidad_cajas, 4);
  assert.equal(siguiente.ficha.especies[0].cantidad_cajas, 5);
  assert.notEqual(primera.monitoreo.data.condicion_observada, siguiente.monitoreo.data.condicion_observada);
  assert(siguiente.evidencias.data.items.every(f => f.ruta.includes(entrada(2).visita)));
});

for (const rol of [1, 2, 5]) test('rol ' + rol + ' no consulta evidencias desde este módulo de campo', async () => {
  const e = entorno();
  await assert.rejects(e.api.consultar({ ...entrada(), rol })); assert.equal(e.llamadas.length, 0);
});

test('sesión ajena, cuenta inactiva y rol cambiado se rechazan antes de leer fichas', async () => {
  for (const ajuste of [{ actor: trabajadorEjemplo }, { activo: false }, { rol: 4 }]) {
    const e = entorno(); Object.assign(e.estado, ajuste);
    await assert.rejects(e.api.consultar(entrada())); assert.equal(e.llamadas.length, 0);
  }
});

test('trabajador consulta su ficha; no acepta una ficha vinculada a otro trabajador', async () => {
  const e = entorno({ rol: 4 }); assert((await e.api.consultar(entrada(2, 4))).completa);
  e.estado.resolver = nombre => nombre === 'obtener_formulario_tecnico' ? { data: { ...fichaEjemplo(2), asignacion: { ...fichaEjemplo(2).asignacion, trabajador_id: idVisitaEjemplo(99) } } } : undefined;
  await assert.rejects(e.api.consultar(entrada(2, 4)), /corresponden/);
});

test('cero fotos y monitoreo ausente son resultados vacíos reales, sin inventar ejemplos', async () => {
  const e = entorno(); e.estado.sinFotos = true; e.estado.sinMonitoreo = true;
  const d = await e.api.consultar(entrada());
  assert.equal(d.monitoreo.data, null); assert.deepEqual(d.evidencias.data.items, []); assert(d.completa);
  assert(!e.llamadas.some(c => c.nombre === 'firmar'));
});

for (const bloque of ['Fotos', 'Monitoreo']) test('fallo de ' + bloque + ' se comunica y no se convierte en un registro vacío', async () => {
  const e = entorno(); e.estado['fallo' + bloque] = true;
  const d = await e.api.consultar(entrada()); const v = bloque === 'Fotos' ? d.evidencias : d.monitoreo;
  assert.match(v.error, /permiso/); assert(!Object.hasOwn(v, 'data')); assert.equal(d.completa, false);
  assert(d.ficha.visita.id);
});

test('cada firma debe corresponder al mismo origen, bucket y ruta; nunca acepta URLs ajenas', async () => {
  const e = entorno(); e.estado.firmaAjena = true;
  const d = await e.api.consultar(entrada()); assert(!d.completa); assert(d.evidencias.data.items.every(f => f.url === null));
  const path = fotosEjemplo()[0].ruta_storage;
  for (const url of ['javascript:alert(1)', origen + '/storage/v1/object/public/kaabmap-evidencias-visitas/' + path,
    origen + '/storage/v1/object/sign/kaabmap-evidencias-visitas/otra.png?token=demo',
    'https://usuario:clave@almacenamiento.kaabmap.test/storage/v1/object/sign/kaabmap-evidencias-visitas/' + path + '?token=demo']) assert.equal(urlEvidenciaSegura(url, path, origen), null);
});

test('rechaza evidencia de otra visita, posiciones repetidas, rutas manipuladas y más de 20 fotos', () => {
  const fotos = fotosEjemplo(), visita = entrada().visita;
  for (const rows of [[{ ...fotos[0], visita_tecnica_id: entrada(2).visita }], [fotos[0], { ...fotos[1], posicion: 1 }],
    [{ ...fotos[0], ruta_storage: '../otra.png' }], fotosEjemplo(1, 21)]) assert.throws(() => normalizarEvidencias(rows, visita));
  assert.equal(normalizarEvidencias(fotosEjemplo(1, 20), visita).length, 20);
});

test('no se mezcla una ficha con otra asignación ni con otro meliponario', () => {
  for (const ref of [{ ...entrada(), visita: entrada(2).visita }, { ...entrada(), asignacion: entrada(2).asignacion }, { ...entrada(), meliponario: idVisitaEjemplo(11) }]) {
    assert.throws(() => normalizarFichaVisita(fichaEjemplo(), ref));
  }
});

test('monitoreo conserva texto completo, saltos de línea y ausencia de respuestas', () => {
  const m = monitoreoEjemplo(); m.observaciones = 'Primera línea\nSegunda línea'; m.recomendaciones = null;
  assert.equal(normalizarMonitoreo(m).observaciones, m.observaciones);
  assert.equal(normalizarMonitoreo(m).recomendaciones, null);
  assert.throws(() => normalizarMonitoreo({})); assert.throws(() => normalizarMonitoreo(undefined));
});

test('un cambio de sesión al terminar descarta todos los datos recién leídos', async () => {
  const e = entorno(); e.estado.resolver = nombre => { if (nombre === 'listar_evidencias_visita_tecnica') e.estado.actor = trabajadorEjemplo; };
  await assert.rejects(e.api.consultar(entrada()), /sesión/);
});

test('cancelación no entrega una respuesta parcial ni vuelve a solicitar fotografías', async () => {
  const e = entorno(), abort = new AbortController();
  e.estado.resolver = nombre => { if (nombre === 'obtener_monitoreo_visita_tecnica') abort.abort(); };
  await assert.rejects(e.api.consultar(entrada(), { signal: abort.signal }), error => error.name === 'AbortError');
  assert(e.llamadas.filter(c => c.nombre === 'listar_evidencias_visita_tecnica').length <= 1);
});

test('contrato vigente conserva aprobadas sin referencia y enlaza solo las fichas de la bandeja', async () => {
  const e = entorno(), { visitas: rows, aviso } = await e.api.historial(coordinadorEjemplo, meliponarioEjemplo);
  assert.equal(rows.length, 2); assert.equal(rows[0].tipo_visita, 'seguimiento');
  assert.equal(rows[1].visita_tecnica_id, null); assert.equal(rows[0].visita_tecnica_id, entrada(2).visita);
  assert.match(aviso, /anteriores/);
  const c = e.llamadas.find(c => c.nombre === 'coord_bandeja_formularios_tecnicos');
  assert.equal(c.filtros.meliponario_id, meliponarioEjemplo);
  assert.equal(e.llamadas.filter(c => /guardar|asignar|resolver|enviar/.test(c.nombre)).length, 0);
});

test('un fallo al localizar fichas no borra las fechas ni los estados del historial', async () => {
  const e = entorno(); e.estado.resolver = nombre => nombre === 'coord_bandeja_formularios_tecnicos' ? { error: { code: '42501' } } : undefined;
  const d = await e.api.historial(coordinadorEjemplo, meliponarioEjemplo);
  assert.equal(d.visitas.length, 2); assert.match(d.aviso, /referencias/);
  assert(d.visitas.every(f => f.visita_tecnica_id === null));
});

test('una referencia ausente no se sustituye por la ficha más reciente ni por otra con igual nombre', () => {
  const rows = normalizarHistorialVisitas(historialEjemplo(), [filaEjemplo(2)], meliponarioEjemplo);
  assert.equal(rows[1].visita_tecnica_id, null); assert.equal(rows[0].visita_tecnica_id, entrada(2).visita);
  assert.throws(() => normalizarHistorialVisitas(historialEjemplo(), [{ ...filaEjemplo(1), meliponario_id: idVisitaEjemplo(11) }], meliponarioEjemplo));
});

test('historial ampliado abre cada ficha por su identificador sin consultar la bandeja', async () => {
  const e = entorno();
  e.estado.datosRpcs.coord_historial_visitas_tecnicas = historialEjemplo().map((f, i) => ({ ...f, visita_tecnica_id: entrada(i + 1).visita }));
  const { visitas, aviso } = await e.api.historial(coordinadorEjemplo, meliponarioEjemplo);
  assert.equal(visitas[1].visita_tecnica_id, entrada(1).visita);
  assert.equal(visitas[0].visita_tecnica_id, entrada(2).visita); assert.equal(aviso, '');
  assert(!e.llamadas.some(c => c.nombre === 'coord_bandeja_formularios_tecnicos'));
});

test('solo visitas aprobadas sin referencia no provocan una búsqueda imposible en la bandeja', async () => {
  const e = entorno(); e.estado.datosRpcs.coord_historial_visitas_tecnicas = [historialEjemplo()[0]];
  const { visitas, aviso } = await e.api.historial(coordinadorEjemplo, meliponarioEjemplo);
  assert.equal(visitas.length, 1); assert.equal(visitas[0].visita_tecnica_id, null); assert.match(aviso, /anteriores/);
  assert(!e.llamadas.some(c => c.nombre === 'coord_bandeja_formularios_tecnicos'));
});

test('la ficha devuelta para corrección conserva su estado y no se busca en la bandeja de revisión', async () => {
  const e = entorno(); e.estado.datosRpcs.coord_historial_visitas_tecnicas = [{ ...historialEjemplo()[1], estado_formulario: 'correccion' }];
  const { visitas } = await e.api.historial(coordinadorEjemplo, meliponarioEjemplo);
  assert.equal(visitas[0].estado_formulario, 'correccion'); assert.equal(visitas[0].visita_tecnica_id, null);
  assert(!e.llamadas.some(c => c.nombre === 'coord_bandeja_formularios_tecnicos'));
});

test('el historial nunca habilita borradores aunque reciba su identificador', async () => {
  const e = entorno(); e.estado.datosRpcs.coord_historial_visitas_tecnicas = [{ ...historialEjemplo()[1], estado_formulario: 'borrador', visita_tecnica_id: entrada(2).visita }];
  const { visitas, aviso } = await e.api.historial(coordinadorEjemplo, meliponarioEjemplo);
  assert.equal(visitas[0].visita_tecnica_id, null); assert.equal(aviso, '');
  assert(!e.llamadas.some(c => c.nombre === 'coord_bandeja_formularios_tecnicos'));
});

test('rechaza dos asignaciones que apunten a una misma ficha y referencias en conflicto', () => {
  const h = historialEjemplo().map(f => ({ ...f, visita_tecnica_id: entrada(1).visita }));
  assert.throws(() => normalizarHistorialVisitas(h, [], meliponarioEjemplo));
  const r = [{ ...historialEjemplo()[1], visita_tecnica_id: entrada(1).visita }];
  assert.throws(() => normalizarHistorialVisitas(r, [filaEjemplo(2)], meliponarioEjemplo));
});

test('historial vacío termina sin buscar referencias ni insertar visitas de ejemplo', async () => {
  const e = entorno(); e.estado.datosRpcs.coord_historial_visitas_tecnicas = [];
  assert.deepEqual(await e.api.historial(coordinadorEjemplo, meliponarioEjemplo), { visitas: [], aviso: '' });
  assert(!e.llamadas.some(c => c.nombre === 'coord_bandeja_formularios_tecnicos'));
});

test('un permiso denegado al leer historial se muestra como error y no intenta otra fuente', async () => {
  const e = entorno(); e.estado.resolver = n => n === 'coord_historial_visitas_tecnicas' ? { error: { code: '42501' } } : undefined;
  await assert.rejects(e.api.historial(coordinadorEjemplo, meliponarioEjemplo), /permiso/);
  assert(!e.llamadas.some(c => c.nombre === 'coord_bandeja_formularios_tecnicos'));
});

test('distingue corrección de una ficha enviada y una nueva visita de corrección de datos', async () => {
  const llamadas = [], flujo = crearFlujoVisitas({ rpc(n, args) { llamadas.push({ n, args }); return Promise.resolve({ data: entrada(2).asignacion }); } });
  await flujo.asignar(meliponarioEjemplo, idVisitaEjemplo(20), trabajadorEjemplo, 'Revisar conteos y bases.', 'correccion_datos');
  assert.equal(llamadas[0].n, 'coord_asignar_visita_grupo'); assert.equal(llamadas[0].args.p_tipo_visita, 'correccion_datos');
  assert(!Object.hasOwn(llamadas[0].args, 'p_visita_tecnica_id'));
  assert.throws(() => flujo.asignar(meliponarioEjemplo, idVisitaEjemplo(20), trabajadorEjemplo, 'Corto', 'seguimiento'));
});

test('solo ofrece visitas posteriores tras verificación y cuando no existe una asignación vigente', () => {
  const r = { puede_programar: true, asignacion_activa_id: null, verificado_tecnicamente: true };
  assert.deepEqual(tiposPermitidos(r), ['seguimiento', 'correccion_datos']);
  assert.deepEqual(tiposPermitidos({ ...r, verificado_tecnicamente: false }), ['levantamiento_tecnico']);
  assert.deepEqual(tiposPermitidos({ ...r, asignacion_activa_id: entrada().asignacion }), []);
  assert.deepEqual(tiposPermitidos({ ...r, puede_programar: false }), []);
  assert.deepEqual(tiposPermitidos({}), []);
});

test('los datos del ejemplo local no se importan desde la aplicación de producción', async () => {
  async function revisar(dir) {
    for (const ent of await readdir(dir, { withFileTypes: true })) {
      const url = new URL(ent.name + (ent.isDirectory() ? '/' : ''), dir);
      if (ent.isDirectory()) await revisar(url);
      else if (/\.(jsx?|mjs|css)$/.test(ent.name)) {
        const contenido = await readFile(url, 'utf8');
        assert(!/visitasMonitoreo|demo-visitas|EJEMPLO_LOCAL_VISITAS_20261201/.test(contenido), 'Importación de datos locales en ' + url);
      }
    }
  }
  await revisar(new URL('../src/', import.meta.url));
});
