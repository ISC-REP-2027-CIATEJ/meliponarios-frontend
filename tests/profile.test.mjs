import test from 'node:test';
import assert from 'node:assert/strict';
import { crearPerfilApi } from '../src/features/profile/profileApi.mjs';
import { datosPerfil, normalizarPerfil, prepararAvatar, rutaAvatarPropia } from '../src/features/profile/profileModel.mjs';
import { crearSesionSegura } from '../src/features/auth/secureSession.mjs';
import { actorPerfil, clientePerfil, otroPerfil, pngPerfil } from './fixtures/clientProfile.mjs';

async function entorno(opciones, ejecutar) {
  const e = await clientePerfil(opciones);
  try { await ejecutar({ ...e, api: crearPerfilApi(e.cliente, null) }); }
  finally { await e.cerrar(); }
}
test('datos personales: columnas permitidas, campos vacíos y teléfono opcional', () => {
  assert.deepEqual(datosPerfil({ nombre: ' María ', apellidos: ' Pérez ', telefono: ' ', rol_id: 1, activo: false }),
    { nombre: 'María', apellidos: 'Pérez', telefono: null });
  assert.throws(() => datosPerfil({ nombre: ' ', apellidos: 'Pérez' }));
  assert(rutaAvatarPropia(actorPerfil, 'perfiles/' + actorPerfil + '/avatar.png'));
  assert(!rutaAvatarPropia(actorPerfil, 'perfiles/' + otroPerfil + '/avatar.png'));
  assert(!rutaAvatarPropia(actorPerfil, 'perfiles/' + actorPerfil + '/../avatar.png'));
});
test('archivo: rechaza SVG, MIME falso y más de 5 MiB; acepta firma PNG real', async () => {
  const foto = await prepararAvatar(pngPerfil()); assert.equal(foto.ext, 'png');
  await assert.rejects(prepararAvatar(new Blob(['<svg/>'], { type: 'image/svg+xml' })));
  await assert.rejects(prepararAvatar(new Blob([await pngPerfil().arrayBuffer()], { type: 'image/jpeg' })));
  await assert.rejects(prepararAvatar(new Blob([new Uint8Array(5 * 1024 * 1024 + 1)])));
});
test('MFA pendiente o cuenta inactiva: bloquea perfiles y Storage antes de leerlos', async () => {
  for (const opciones of [{ rol: 1 }, { factor: true }, { activo: false }]) await entorno(opciones, async e => {
    await assert.rejects(e.api.consultar(actorPerfil));
    await assert.rejects(e.api.subirFoto(actorPerfil, pngPerfil()));
    assert(!e.llamadas.some(llamada => llamada.url.pathname === '/rest/v1/perfiles' || llamada.url.pathname.startsWith('/storage/')));
  });
});
test('SDK: guarda solo mis tres columnas y conserva rol, estado y fotografía', async () => {
  await entorno({}, async e => {
    const guardado = await e.api.guardarDatos(actorPerfil, { nombre: ' Nuevo ', apellidos: ' Apellido ', telefono: '9992223344', rol_id: 1 });
    assert.equal(guardado.nombre, 'Nuevo'); assert.equal(guardado.rolId, 5);
    const escritura = e.llamadas.find(llamada => llamada.metodo === 'PATCH');
    assert.deepEqual(escritura.cuerpo, { nombre: 'Nuevo', apellidos: 'Apellido', telefono: '9992223344' });
    assert.equal(escritura.url.searchParams.get('id'), 'eq.' + actorPerfil);
    assert.equal(e.llamadas.filter(llamada => llamada.metodo === 'PATCH').length, 1);
  });
});
test('respuesta de escritura perdida: no repite el guardado ni lo presenta como confirmado', async () => {
  await entorno({ falloDatos: true }, async e => {
    await assert.rejects(e.api.guardarDatos(actorPerfil, { nombre: 'Nuevo', apellidos: 'Apellido' }), /antes de repetirlo/);
    assert.equal(e.llamadas.filter(llamada => llamada.metodo === 'PATCH').length, 1);
    assert.equal(e.state.perfil.nombre, 'Nuevo');
  });
});
test('SDK: carga primero el avatar propio y después confirma la asociación con la RPC nueva', async () => {
  await entorno({}, async e => {
    const perfil = await e.api.subirFoto(actorPerfil, pngPerfil());
    assert.equal(perfil.foto, 'perfiles/' + actorPerfil + '/avatar.png');
    const carga = e.llamadas.findIndex(llamada => llamada.url.pathname.startsWith('/storage/') && llamada.metodo === 'POST');
    const asociacion = e.llamadas.findIndex(llamada => llamada.url.pathname.endsWith('/actualizar_mi_foto_perfil'));
    assert(carga >= 0 && asociacion > carga);
    const peticion = e.llamadas[carga];
    assert.equal(new Headers(peticion.options.headers).get('x-upsert'), 'true');
    assert.equal(peticion.cuerpo.get('cacheControl'), '0');
    assert.deepEqual(e.llamadas[asociacion].cuerpo, { p_ruta_storage: perfil.foto });
    assert(!JSON.stringify(e.llamadas.map(llamada => llamada.cuerpo)).includes('registrationToken'));
  });
});
test('cambio de cuenta después de cargar: nunca asocia la fotografía a la cuenta nueva', async () => {
  await entorno({ cambioTrasSubir: true }, async e => {
    await assert.rejects(e.api.subirFoto(actorPerfil, pngPerfil()), /sesión cambió/);
    assert(!e.llamadas.some(llamada => llamada.url.pathname.endsWith('/actualizar_mi_foto_perfil')));
  });
});
test('fallo de asociación: no borra el avatar existente ni reintenta una escritura', async () => {
  await entorno({ falloFoto: true }, async e => {
    await assert.rejects(e.api.subirFoto(actorPerfil, pngPerfil()), /23514/);
    assert.equal(e.llamadas.filter(llamada => llamada.url.pathname.endsWith('/actualizar_mi_foto_perfil')).length, 1);
    assert(!e.llamadas.some(llamada => llamada.metodo === 'DELETE'));
  });
});
test('quitar fotografía confirma la referencia nula sin borrar archivos de otra pestaña', async () => {
  await entorno({}, async e => {
    e.state.perfil.foto_perfil_storage = 'perfiles/' + actorPerfil + '/avatar.png';
    const guardado = await e.api.quitarFoto(actorPerfil);
    assert.equal(guardado.foto, null);
    assert.equal(e.llamadas.filter(llamada => llamada.url.pathname.endsWith('/quitar_mi_foto_perfil')).length, 1);
    assert(!e.llamadas.some(llamada => llamada.url.pathname.startsWith('/storage/')));
  });
});
test('descarga privada: solo ruta propia, sin caché y sin crear una URL pública', async () => {
  await entorno({}, async e => {
    await assert.rejects(e.api.imagen(actorPerfil, 'perfiles/' + otroPerfil + '/avatar.png'));
    const foto = await e.api.imagen(actorPerfil, 'perfiles/' + actorPerfil + '/avatar.png');
    assert.equal(foto.type, 'image/png');
    const descarga = e.llamadas.find(llamada => llamada.url.pathname.startsWith('/storage/') && llamada.metodo === 'GET');
    assert.equal(descarga.options.cache, 'no-store'); assert(descarga.url.searchParams.has('cacheNonce'));
    assert(!e.llamadas.some(llamada => llamada.url.pathname.includes('/public/')));
  });
});
test('cancelar lectura no pide datos y un perfil ajeno nunca se normaliza como propio', async () => {
  await entorno({}, async e => {
    const control = new AbortController(); control.abort();
    const antes = e.llamadas.length;
    await assert.rejects(e.api.consultar(actorPerfil, { signal: control.signal }), { name: 'AbortError' });
    assert.equal(e.llamadas.length, antes);
    assert.throws(() => normalizarPerfil({ ...e.state.perfil, id: otroPerfil }, actorPerfil));
  });
});
test('la sesión usa el nombre editado en perfiles en lugar de metadatos anteriores', async () => {
  await entorno({}, async e => {
    e.state.perfil.foto_perfil_storage = 'perfiles/' + actorPerfil + '/avatar.png';
    const mfa = { acceso: async () => ({ usuario: e.user(), seguridad: { roleId: 5, requiereMfa: false } }), verificando: () => false };
    const sesion = await crearSesionSegura(e.cliente, mfa).getSession();
    assert.equal(sesion.name, 'Nombre actual Apellido actual');
    assert.equal(sesion.photoPath, e.state.perfil.foto_perfil_storage);
    assert.notEqual(sesion.name, 'Nombre anterior Apellido anterior');
  });
});
