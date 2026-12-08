import test from 'node:test';
import assert from 'node:assert/strict';
import { crearCatalogoEspecies } from '../src/features/adminSpecies/especiesApi.mjs';
import { filtrarEspecies, normalizarEspecie, prepararNombresEspecie } from '../src/features/adminSpecies/especiesModel.mjs';
import { adminLocal, crearEntornoLocal, especiesLocales, idLocal } from './fixtures/especiesCercanos.mjs';

function entorno() { const e = crearEntornoLocal(); return { ...e, api: crearCatalogoEspecies(e.cliente) }; }
const nombres = { nombreCientifico: '  Nombre científico local  ', nombreComun: '  ' };
const escrituras = e => e.llamadas.filter(c => /^admin_(crear|actualizar|cambiar_estado)_especie$/.test(c.nombre));

test('el catálogo recupera activas e inactivas aunque el servidor devuelva páginas pequeñas', async () => {
  const e = entorno(); e.estado.pageSize = 1;
  const rows = await e.api.listar(adminLocal);
  assert.equal(rows.length, 3); assert.equal(rows.filter(row => !row.activo).length, 1);
  assert.equal(e.llamadas.filter(c => c.nombre === 'admin_listar_especies').length, 4);
  assert.equal(escrituras(e).length, 0);
});
test('búsqueda por nombre científico o común y estado conserva identificadores e historial', () => {
  const rows = especiesLocales();
  assert.equal(filtrarEspecies(rows, 'xunaan')[0].id, rows[0].id);
  assert.equal(filtrarEspecies(rows, 'Frieseomelitta', 'activas').length, 1);
  assert.equal(filtrarEspecies(rows, '', 'inactivas').length, 1);
  assert.equal(rows.length, 3);
});
test('nombres recortados, común vacío nulo y límites de caracteres corresponden al contrato SQL', () => {
  assert.deepEqual(prepararNombresEspecie(nombres), { p_nombre_cientifico: 'Nombre científico local', p_nombre_comun: null });
  for (const nombreCientifico of ['', '  ', 'ab', 'x'.repeat(181)]) assert.throws(() => prepararNombresEspecie({ nombreCientifico }));
  assert.throws(() => prepararNombresEspecie({ nombreCientifico: 'Melipona', nombreComun: 'x'.repeat(181) }));
  assert.equal(Array.from(prepararNombresEspecie({ nombreCientifico: '𐐀'.repeat(180) }).p_nombre_cientifico).length, 180);
});
for (const rol of [2, 3, 4, 5]) test('rol ' + rol + ' no puede listar ni crear especies desde este catálogo', async () => {
  const e = entorno(); e.estado.rol = rol;
  await assert.rejects(e.api.listar(adminLocal), error => error.code === 'ACCESO_DENEGADO');
  await assert.rejects(e.api.guardar(adminLocal, null, nombres));
  assert(!e.llamadas.some(c => c.nombre.startsWith('admin_')));
});
test('sesión diferente, cuenta inactiva y AAL1 se bloquean antes de consultar especies', async () => {
  for (const ajuste of [{ actor: idLocal(9) }, { activo: false }, { aal: 'aal1' }]) {
    const e = entorno(); Object.assign(e.estado, ajuste);
    await assert.rejects(e.api.listar(adminLocal));
    assert(!e.llamadas.some(c => c.nombre.startsWith('admin_')));
  }
});
test('crear envía solo los nombres al RPC y confirma el identificador; no permite elegir rol o estado', async () => {
  const e = entorno(); const id = await e.api.guardar(adminLocal, null, { ...nombres, activo: false, rol_id: 1 });
  assert.equal(e.estado.especies.at(-1).id, id); assert(e.estado.especies.at(-1).activo);
  assert.deepEqual(escrituras(e)[0].args, { p_nombre_cientifico: 'Nombre científico local', p_nombre_comun: null });
});
test('editar conserva la identidad y el estado de la especie; desactivar conserva referencias anteriores', async () => {
  const e = entorno(); const row = structuredClone(e.estado.especies[0]), referenciaHistorica = { especie_id: row.id, cantidad_cajas: 4 };
  await e.api.guardar(adminLocal, row, { nombreCientifico: row.nombre_cientifico, nombreComun: 'Nombre común actualizado' });
  assert.equal(e.estado.especies[0].id, row.id); assert(e.estado.especies[0].activo);
  await e.api.cambiarEstado(adminLocal, structuredClone(e.estado.especies[0]));
  assert.equal(e.estado.especies[0].activo, false); assert.equal(e.estado.especies.length, 3);
  assert.equal(referenciaHistorica.especie_id, e.estado.especies[0].id);
  await e.api.cambiarEstado(adminLocal, structuredClone(e.estado.especies[0]));
  assert.equal(e.estado.especies[0].activo, true);
  assert(!e.llamadas.some(c => /eliminar|borrar|delete/.test(c.nombre)));
});
test('un registro modificado mientras se edita exige actualizar y no envía la escritura', async () => {
  const e = entorno(); const previa = structuredClone(e.estado.especies[0]); e.estado.especies[0].nombre_comun = 'Cambió en otra sesión';
  await assert.rejects(e.api.guardar(adminLocal, previa, nombres), error => error.code === 'REGISTRO_CAMBIO' && error.bloqueante);
  assert.equal(escrituras(e).length, 0);
});
test('un cambio de rol después de comprobar el registro impide enviar la modificación', async () => {
  const e = entorno(); const previa = structuredClone(e.estado.especies[0]);
  e.estado.resolver = (nombre, args, { filtros }) => {
    if (nombre === 'admin_listar_especies' && filtros.id) {
      e.estado.rol = 4; return { data: previa, error: null };
    }
  };
  await assert.rejects(e.api.guardar(adminLocal, previa, nombres));
  assert.equal(escrituras(e).length, 0);
});
test('una sesión que cambia al consultar el perfil no usa el nuevo actor para guardar', async () => {
  const e = entorno(); e.estado.perfilConsultado = () => { e.estado.actor = idLocal(99); };
  await assert.rejects(e.api.guardar(adminLocal, null, nombres));
  assert.equal(escrituras(e).length, 0);
});
test('el nombre repetido devuelve un mensaje útil sin exponer SQL ni reintentar', async () => {
  const e = entorno(); e.estado.resolver = n => n === 'admin_crear_especie' ? { error: { code: '23505', message: 'SQL interno' } } : undefined;
  await assert.rejects(e.api.guardar(adminLocal, null, nombres), error => error.code === 'NOMBRE_REPETIDO' && !error.message.includes('SQL interno') && !error.incierto);
  assert.equal(escrituras(e).length, 1);
});
test('una respuesta de red incierta se bloquea y no crea la especie una segunda vez', async () => {
  const e = entorno(); e.estado.resolver = n => { if (n === 'admin_crear_especie') throw new Error('Conexión perdida'); };
  await assert.rejects(e.api.guardar(adminLocal, null, nombres), error => error.incierto && error.bloqueante);
  assert.equal(escrituras(e).length, 1);
});
test('crear sin UUID y actualizar con respuesta incompleta se consideran resultados inciertos', async () => {
  for (const crear of [true, false]) {
    const e = entorno(); e.estado.resolver = n => n === (crear ? 'admin_crear_especie' : 'admin_actualizar_especie') ? { data: crear ? null : {} } : undefined;
    await assert.rejects(e.api.guardar(adminLocal, crear ? null : especiesLocales()[0], nombres), error => error.incierto);
    assert.equal(escrituras(e).length, 1);
  }
});
test('dos envíos simultáneos de la misma cuenta no producen dos altas', async () => {
  const e = entorno(), primera = e.api.guardar(adminLocal, null, nombres);
  await assert.rejects(e.api.guardar(adminLocal, null, nombres), error => error.code === 'OPERACION_EN_CURSO');
  await primera; assert.equal(escrituras(e).length, 1);
});
test('se descarta el catálogo si la cuenta pierde acceso al terminar la lectura', async () => {
  const e = entorno(); e.estado.pageSize = 1; let paginas = 0;
  e.estado.resolver = nombre => { if (nombre === 'admin_listar_especies' && ++paginas === 4) { e.estado.activo = false; return { data: [], error: null }; } };
  await assert.rejects(e.api.listar(adminLocal), error => error.code === 'ACCESO_DENEGADO');
});
test('la cancelación y los registros repetidos no entregan un catálogo parcial', async () => {
  const e = entorno(), abort = new AbortController();
  e.estado.resolver = n => { if (n === 'admin_listar_especies') abort.abort(); };
  await assert.rejects(e.api.listar(adminLocal, { signal: abort.signal }), error => error.name === 'AbortError');
  const otro = entorno(); otro.estado.resolver = n => n === 'admin_listar_especies' ? { data: [especiesLocales()[0], especiesLocales()[0]], error: null } : undefined;
  await assert.rejects(otro.api.listar(adminLocal), error => error.code === 'RESPUESTA_INVALIDA');
});

function multimedia() {
  const e = entorno();
  const especie = Object.assign(e.estado.especies[0], { imagen_storage: null, audio_storage: null });
  const subidas = [];
  e.cliente.storage = { from(bucket) {
    assert.equal(bucket, 'kaabmap-especies');
    return { async upload(path, blob, opciones) {
      subidas.push({ path, tipo: blob.type, opciones });
      return { data: { path } };
    } };
  } };
  e.estado.resolver = (nombre, args) => {
    if (nombre !== 'admin_actualizar_multimedia_especie') return;
    for (const tipo of ['imagen', 'audio']) {
      if (args['p_quitar_' + tipo]) especie[tipo + '_storage'] = null;
      if (args['p_' + tipo + '_storage']) especie[tipo + '_storage'] = args['p_' + tipo + '_storage'];
    }
    return { data: { especie_id: especie.id, imagen_storage: especie.imagen_storage, audio_storage: especie.audio_storage } };
  };
  return { ...e, especie, subidas };
}

test('asocia, reemplaza y retira medios por RPC sin borrar un objeto que otra operación pueda usar', async () => {
  const e = multimedia(), imagen = new Blob(['imagen'], { type: 'image/png' });
  const audio = new Blob(['audio'], { type: 'audio/ogg' });
  const [inicio] = await e.api.listar(adminLocal);
  await e.api.guardarMultimedia(adminLocal, inicio, { imagen, audio });
  const [asociada] = await e.api.listar(adminLocal);
  assert(asociada.imagen_storage?.endsWith('.png'));
  assert(asociada.audio_storage?.endsWith('.ogg'));
  assert(e.subidas.every(({ path, opciones }) =>
    path.startsWith('especies/' + inicio.id + '/') && opciones.headers.Authorization === 'Bearer sesion-fabricada' && !opciones.upsert));
  await e.api.guardarMultimedia(adminLocal, asociada, { imagen, audio: 'quitar' });
  const [final] = await e.api.listar(adminLocal);
  assert.notEqual(final.imagen_storage, asociada.imagen_storage);
  assert.equal(final.audio_storage, null);
  const cambios = e.llamadas.filter(c => c.nombre === 'admin_actualizar_multimedia_especie');
  assert.equal(cambios.length, 2);
  assert.equal(cambios[1].args.p_quitar_audio, true);
  assert(cambios.every(c => c.headers.Authorization === 'Bearer sesion-fabricada' && c.reintentar === false));
});

test('medios rechazan formatos, tamaños, rutas ajenas e identidades sin AAL2', async () => {
  const e = multimedia(), previa = structuredClone(e.especie);
  await assert.rejects(e.api.guardarMultimedia(adminLocal, previa, { imagen: new Blob(['x'], { type: 'text/html' }) }), { code: 'ARCHIVO_INVALIDO' });
  await assert.rejects(e.api.guardarMultimedia(adminLocal, previa, {
    imagen: new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: 'image/png' }),
  }), { code: 'ARCHIVO_INVALIDO' });
  assert.throws(() => normalizarEspecie({ ...previa, imagen_storage: 'especies/' + idLocal(99) + '/archivo.png' }));
  e.estado.aal = 'aal1';
  await assert.rejects(e.api.guardarMultimedia(adminLocal, previa, { audio: 'quitar' }), { code: 'ACCESO_DENEGADO' });
  assert.equal(e.subidas.length, 0);
  assert.equal(e.llamadas.filter(c => c.nombre === 'admin_actualizar_multimedia_especie').length, 0);
});

test('una asociación posiblemente guardada exige releer y no reintenta su escritura', async () => {
  const e = multimedia(), original = e.estado.resolver;
  e.estado.resolver = (nombre, args) => {
    const resultado = original(nombre, args);
    if (nombre === 'admin_actualizar_multimedia_especie') throw new Error('Respuesta perdida');
    return resultado;
  };
  await assert.rejects(e.api.guardarMultimedia(adminLocal, structuredClone(e.especie), {
    audio: new Blob(['audio'], { type: 'audio/mpeg' }),
  }), error => error.incierto && error.bloqueante);
  assert.equal(e.llamadas.filter(c => c.nombre === 'admin_actualizar_multimedia_especie').length, 1);
  const [actual] = await e.api.listar(adminLocal);
  assert(actual.audio_storage.endsWith('.mp3'));
});

function conMediosGenerales() {
  const e = entorno(), subidas = [];
  for (const row of e.estado.especies) Object.assign(row, { imagen_storage: null, audio_storage: null });
  e.cliente.storage = { from(bucket) {
    assert.equal(bucket, 'kaabmap-especies');
    return { async upload(path, blob, opciones) { subidas.push({ path, tipo: blob.type, opciones }); return { data: { path } }; } };
  } };
  e.estado.resolver = (nombre, args) => {
    if (nombre === 'admin_listar_especies') {
      for (const row of e.estado.especies) if (!Object.hasOwn(row, 'imagen_storage')) Object.assign(row, { imagen_storage: null, audio_storage: null });
      return undefined;
    }
    if (nombre !== 'admin_actualizar_multimedia_especie') return undefined;
    const row = e.estado.especies.find(s => s.id === args.p_especie_id);
    for (const tipo of ['imagen', 'audio']) {
      if (args['p_quitar_' + tipo]) row[tipo + '_storage'] = null;
      if (args['p_' + tipo + '_storage']) row[tipo + '_storage'] = args['p_' + tipo + '_storage'];
    }
    return { data: { especie_id: row.id, imagen_storage: row.imagen_storage, audio_storage: row.audio_storage } };
  };
  return { ...e, subidas };
}
const asociaciones = e => e.llamadas.filter(c => c.nombre === 'admin_actualizar_multimedia_especie');

test('crear especie con foto sube el archivo bajo la nueva especie y lo asocia en la misma operación', async () => {
  const e = conMediosGenerales(), imagen = new Blob(['foto'], { type: 'image/webp' });
  const id = await e.api.guardar(adminLocal, null, { nombreCientifico: 'Scaptotrigona pectoralis' }, { imagen });
  assert.equal(escrituras(e).length, 1);
  assert.equal(e.subidas.length, 1);
  assert(e.subidas[0].path.startsWith('especies/' + id + '/') && e.subidas[0].path.endsWith('.webp'));
  assert.equal(asociaciones(e).length, 1);
  assert.equal(e.estado.especies.find(s => s.id === id).imagen_storage, e.subidas[0].path);
});

test('cambiar solo la foto no reescribe los nombres; cambiar solo nombres conserva la foto', async () => {
  const e = conMediosGenerales(); const [inicial] = await e.api.listar(adminLocal);
  await e.api.guardar(adminLocal, inicial, { nombreCientifico: inicial.nombre_cientifico, nombreComun: inicial.nombre_comun || '' },
    { imagen: new Blob(['foto'], { type: 'image/png' }) });
  assert.equal(e.llamadas.filter(c => c.nombre === 'admin_actualizar_especie').length, 0);
  const [conFoto] = await e.api.listar(adminLocal);
  assert(conFoto.imagen_storage?.endsWith('.png'));
  await e.api.guardar(adminLocal, conFoto, { nombreCientifico: conFoto.nombre_cientifico, nombreComun: 'Otro nombre común' });
  const [final] = await e.api.listar(adminLocal);
  assert.equal(final.imagen_storage, conFoto.imagen_storage);
  assert.equal(asociaciones(e).length, 1);
});

test('un archivo inválido se rechaza antes de crear la especie', async () => {
  const e = conMediosGenerales();
  assert.throws(() => e.api.guardar(adminLocal, null, nombres, { audio: new Blob(['x'], { type: 'audio/webm' }) }), { code: 'ARCHIVO_INVALIDO' });
  assert.equal(escrituras(e).length, 0); assert.equal(e.subidas.length, 0);
});

test('si la asociación falla después de crear, se bloquea el formulario y no se repite el alta', async () => {
  const e = conMediosGenerales(), original = e.estado.resolver;
  e.estado.resolver = (nombre, args, extra) => nombre === 'admin_actualizar_multimedia_especie'
    ? { error: { code: 'XX000', message: 'fallo interno' } } : original(nombre, args, extra);
  await assert.rejects(e.api.guardar(adminLocal, null, nombres, { audio: new Blob(['a'], { type: 'audio/mpeg' }) }),
    error => error.code === 'MEDIOS_PENDIENTES' && error.bloqueante && error.message.startsWith('La especie se creó'));
  assert.equal(escrituras(e).length, 1);
});

test('el tipo de archivo se deduce de la extensión solo cuando el sistema no informa tipo', async () => {
  const { tipoArchivoEspecie } = await import('../src/features/adminSpecies/mediosEspecie.mjs');
  assert.deepEqual(tipoArchivoEspecie('audio', new File(['a'], 'pronunciacion.m4a')), { mime: 'audio/mp4', extension: 'm4a' });
  assert.deepEqual(tipoArchivoEspecie('audio', new File(['a'], 'nombre.mp3', { type: 'audio/mp3' })), { mime: 'audio/mpeg', extension: 'mp3' });
  assert.equal(tipoArchivoEspecie('audio', new File(['a'], 'nombre.mp3', { type: 'text/plain' })), null);
  assert.equal(tipoArchivoEspecie('imagen', new File(['a'], 'abeja.gif', { type: 'image/gif' })), null);
});
