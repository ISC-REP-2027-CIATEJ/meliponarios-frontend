import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { crearComplementosVisitaApi } from '../src/features/technicalAssignments/complementosVisitaApi.mjs';
import { coordinadorEjemplo, fichaEjemplo, filaEjemplo, fotosEjemplo, monitoreoEjemplo } from './fixtures/visitasMonitoreo.mjs';

test('SDK instalado: PostgREST y Storage usan la sesión pública y devuelven firmas ligadas a las evidencias', async () => {
  const llamadas = [], origen = 'https://sdk.kaabmap.test';
  const client = createClient(origen, 'clave-publica-simulada', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: 'Bearer sesion-simulada-sin-validez' }, async fetch(input, init) {
      const url = new URL(typeof input === 'string' ? input : input.url);
      assert.equal(url.origin, origen);
      llamadas.push({ url: url.href, metodo: init.method || 'GET', body: init.body ? JSON.parse(init.body) : null, headers: Object.fromEntries(new Headers(init.headers)) });
      let data;
      if (url.pathname === '/rest/v1/perfiles') data = { id: coordinadorEjemplo, rol_id: 3, activo: true };
      else if (url.pathname === '/rest/v1/rpc/obtener_formulario_tecnico') data = fichaEjemplo();
      else if (url.pathname === '/rest/v1/rpc/obtener_monitoreo_visita_tecnica') data = monitoreoEjemplo();
      else if (url.pathname === '/rest/v1/rpc/listar_evidencias_visita_tecnica') data = fotosEjemplo();
      else if (url.pathname === '/storage/v1/object/sign/kaabmap-evidencias-visitas') {
        const body = JSON.parse(init.body); assert.equal(body.expiresIn, 120);
        data = body.paths.map(path => ({ path, error: null, signedURL: '/object/sign/kaabmap-evidencias-visitas/' + path + '?token=FIRMA-SIMULADA' }));
      } else throw new Error('Petición inesperada: ' + url.pathname);
      return new Response(JSON.stringify(data), { status: 200, headers: { 'Content-Type': 'application/json' } });
    } },
  });
  client.auth.getUser = async () => ({ data: { user: { id: coordinadorEjemplo } }, error: null });
  const api = crearComplementosVisitaApi(client, { origenAlmacenamiento: origen });
  const ref = filaEjemplo();
  const d = await api.consultar({ actor: coordinadorEjemplo, rol: 3, visita: ref.visita_tecnica_id, asignacion: ref.asignacion_id, meliponario: ref.meliponario_id });
  assert(d.completa); assert.equal(d.evidencias.data.items.length, 2);
  assert(llamadas.every(c => c.headers.authorization === 'Bearer sesion-simulada-sin-validez' && c.headers.apikey === 'clave-publica-simulada'));
  const rpc = llamadas.filter(c => c.url.includes('/rest/v1/rpc/'));
  assert.equal(rpc.length, 3); assert(rpc.every(c => c.metodo === 'POST' && c.body.p_visita_tecnica_id === ref.visita_tecnica_id));
  assert.equal(llamadas.filter(c => c.url.includes('/storage/')).length, 1);
  assert(d.evidencias.data.items.every(f => f.url.startsWith(origen + '/storage/v1/object/sign/kaabmap-evidencias-visitas/')));
});
