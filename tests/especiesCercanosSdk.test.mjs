import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { crearClienteLecturaPublica } from '../src/features/publicMeliponarios/publicApi.mjs';
import { crearApiCercanos } from '../src/features/publicMeliponarios/cercanosApi.mjs';
import { crearCatalogoEspecies } from '../src/features/adminSpecies/especiesApi.mjs';
import { adminLocal, especiesLocales, idLocal, meliponarioCercanoLocal } from './fixtures/especiesCercanos.mjs';

const base = 'https://api.local.kaabmap.test', clave = 'clave-publica-solo-pruebas', token = 'sesion-administrativa-simulada';
const respuesta = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
function transporte(fallo = false) {
  const llamadas = [];
  const sdk = createClient(base, clave, { accessToken: async () => token,
    global: { fetch: async (input, options) => {
      const url = new URL(input); assert.equal(url.origin, base);
      llamadas.push({ url, options, body: options.body ? JSON.parse(options.body) : null });
      if (url.pathname === '/rest/v1/perfiles') return respuesta([{ id: adminLocal, rol_id: 1, activo: true }]);
      if (url.pathname.endsWith('/admin_listar_especies')) return respuesta(especiesLocales()[0]);
      if (url.pathname.endsWith('/admin_crear_especie')) return fallo ? respuesta({ code: 'XX000', message: 'No confirmado' }, 503) : respuesta(idLocal(77));
      if (url.pathname.endsWith('/admin_actualizar_especie')) return respuesta(null);
      throw new Error('Solicitud fuera de los contratos simulados');
    } } });
  const cliente = { from: sdk.from.bind(sdk), rpc: sdk.rpc.bind(sdk),
    auth: { getUser: async () => ({ data: { user: { id: adminLocal } }, error: null }),
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: 'aal2', nextLevel: 'aal2' }, error: null }) } } };
  return { llamadas, api: crearCatalogoEspecies(cliente) };
}
test('SDK instalado conserva métodos POST, nombres de parámetros, UUID y respuesta void de especies', async () => {
  const e = transporte();
  await e.api.guardar(adminLocal, null, { nombreCientifico: 'Especie local nueva', nombreComun: '' });
  await e.api.guardar(adminLocal, especiesLocales()[0], { nombreCientifico: 'Melipona beecheii', nombreComun: 'Nombre local' });
  const rpcs = e.llamadas.filter(c => c.url.pathname.includes('/rpc/'));
  assert(rpcs.every(c => c.options.method === 'POST'));
  assert(rpcs.every(c => new Headers(c.options.headers).get('Authorization') === 'Bearer ' + token));
  assert.deepEqual(rpcs.find(c => c.url.pathname.endsWith('/admin_crear_especie')).body,
    { p_nombre_cientifico: 'Especie local nueva', p_nombre_comun: null });
  assert.equal(rpcs.find(c => c.url.pathname.endsWith('/admin_actualizar_especie')).body.p_especie_id, especiesLocales()[0].id);
});
test('un HTTP 503 durante el alta no provoca reintentos de la RPC en el SDK real', async () => {
  const e = transporte(true);
  await assert.rejects(e.api.guardar(adminLocal, null, { nombreCientifico: 'Especie local nueva' }), error => error.incierto);
  assert.equal(e.llamadas.filter(c => c.url.pathname.endsWith('/admin_crear_especie')).length, 1);
});
test('cercanos usa el cliente público sin sesión persistida y envía la ubicación en el cuerpo, fuera de la URL', async () => {
  const llamadas = []; let configuracion;
  const sdk = crearClienteLecturaPublica((url, key, options) => {
    configuracion = options;
    return createClient(url, key, { ...options, global: { fetch: async (input, opts) => {
      const url = new URL(input); assert.equal(url.origin, base); assert.equal(url.pathname, '/rest/v1/rpc/listar_meliponarios_cercanos');
      llamadas.push({ url, opts, body: JSON.parse(opts.body) }); return respuesta([meliponarioCercanoLocal()]);
    } } });
  }, base, clave);
  const data = await crearApiCercanos(sdk).buscar({ latitud: 20.97543, longitud: -89.61234 });
  assert.equal(configuracion.auth.persistSession, false); assert.equal(configuracion.auth.detectSessionInUrl, false);
  assert.equal(llamadas[0].opts.method, 'POST'); assert.equal(llamadas[0].url.search, '');
  assert.equal(llamadas[0].body.p_latitud, 20.97543); assert.equal(llamadas[0].body.p_offset, 0);
  assert.equal(new Headers(llamadas[0].opts.headers).get('Authorization'), 'Bearer ' + clave);
  assert.equal(data.items[0].distanciaKm, 1);
});
