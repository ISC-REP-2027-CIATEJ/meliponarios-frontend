import test from 'node:test';
import assert from 'node:assert/strict';
import { createAdminUsersApi } from '../src/features/adminUsers/adminUsersApi.mjs';

const id = n => '10000000-0000-4000-8000-' + String(n).padStart(12, '0');
const ruta = n => 'perfiles/' + id(n) + '/avatar.png';
const png = new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], { type: 'image/png' });

function preparar() {
  const f = { usuario: id(1), rol: 1, peticiones: [], imagenes: new Map(), descargar: null };
  const api = createAdminUsersApi({
    auth: { getUser: async () => ({ data: { user: { id: f.usuario } } }) },
    from(tabla) {
      assert.equal(tabla, 'perfiles');
      return { select() { return this; }, eq() { return this; },
        maybeSingle: async () => ({ data: { rol_id: f.rol, activo: true } }) };
    },
    storage: { from(bucket) {
      assert.equal(bucket, 'kaabmap-perfiles');
      return { async download(path, options, fetchOptions) {
        f.peticiones.push(path);
        assert.ok(options.cacheNonce);
        assert.equal(fetchOptions.cache, 'no-store');
        await f.descargar?.(path);
        return f.imagenes.has(path) ? { data: f.imagenes.get(path) } : { error: { status: 404 } };
      } };
    } },
  });
  return { f, api };
}

test('usa la cuenta administradora para leer solo fotos asociadas de perfiles activos de la página', async () => {
  const { f, api } = preparar();
  f.imagenes.set(ruta(3), png);
  const recibidas = [];
  await api.loadProfilePhotos(id(1), [
    { id: id(3), activo: true, rol_id: 3, foto_perfil_storage: ruta(3) },
    { id: id(4), activo: true, foto_perfil_storage: null },
    { id: id(5), activo: true, foto_perfil_storage: ruta(5) },
    { id: id(6), activo: true, foto_perfil_storage: ruta(3) },
    { id: id(7), activo: false, foto_perfil_storage: ruta(7) },
  ], (persona, blob) => recibidas.push([persona, blob]));
  assert.deepEqual(f.peticiones, [ruta(3), ruta(5)]);
  assert.deepEqual(recibidas, [[id(3), png]]);
  await api.loadProfilePhotos(id(1), [{ id: id(3), activo: true, foto_perfil_storage: null }],
    () => assert.fail('una foto desvinculada no se lee'));
  assert.equal(f.peticiones.length, 2);
});

test('las respuestas no se publican al cancelar o cambiar de cuenta y se exige el rol administrador', async () => {
  const { f, api } = preparar();
  f.imagenes.set(ruta(3), png);
  const visible = [{ id: id(3), activo: true, foto_perfil_storage: ruta(3) }];
  const control = new AbortController();
  f.descargar = () => control.abort();
  await api.loadProfilePhotos(id(1), visible, () => assert.fail('lectura cancelada'), { signal: control.signal });
  f.descargar = () => { f.usuario = id(2); };
  await api.loadProfilePhotos(id(1), visible, () => assert.fail('sesión sustituida'));
  f.usuario = id(1); f.rol = 3;
  await assert.rejects(api.loadProfilePhotos(id(1), visible, () => assert.fail('rol incorrecto')), { code: 'ADMIN_ACCESS_DENIED' });
  assert.equal(f.peticiones.length, 2);
});
