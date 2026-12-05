import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { crearAuditoriaApi } from '../src/features/audit/auditApi.mjs';
import { actorAuditoria, eventoAuditoria, exportacionAuditoria, filtrosAuditoria,
  personaAuditoria } from './fixtures/auditoria.mjs';

test('SDK instalado: contratos JSON de consulta, cursor bigint, catálogo y exportación sin conexión real', async () => {
  const llamadas = [], protegido = [];
  const base64 = valor => Buffer.from(JSON.stringify(valor)).toString('base64url');
  const token = base64({ alg: 'HS256', typ: 'JWT' }) + '.' + base64({ sub: actorAuditoria,
    role: 'authenticated', aud: 'authenticated', aal: 'aal2', exp: Math.floor(Date.now() / 1000) + 3600 }) + '.' + Buffer.alloc(32).toString('base64url');
  const usuario = { id: actorAuditoria, aud: 'authenticated', role: 'authenticated',
    email: 'auditoria@kaabmap.test', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
  const cliente = createClient('https://auditoria-sdk.invalid', 'clave-publica-fabricada-para-pruebas', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: async (input, opciones = {}) => {
      const url = new URL(typeof input === 'string' ? input : input.url);
      assert.equal(url.hostname, 'auditoria-sdk.invalid');
      llamadas.push(url.pathname);
      const cabeceras = { 'Content-Type': 'application/json' };
      let data;
      if (url.pathname === '/auth/v1/user') data = usuario;
      else if (url.pathname === '/rest/v1/rpc/kaabmap_mfa_estado') data = {
        rolId: 1, obligatorio: true, factorVerificado: true, requiereVerificacion: false, aal: 'aal2',
      };
      else if (url.pathname === '/rest/v1/rpc/admin_consultar_bitacora') {
        const cuerpo = JSON.parse(opciones.body);
        protegido.push({ tipo: 'consulta', cuerpo });
        assert.equal(cuerpo.p_antes_de_id, '9007199254740993');
        assert.equal(cuerpo.p_limite, 50);
        assert.equal(cuerpo.p_desde, '2026-12-01T06:00:00.000Z');
        assert.equal(cuerpo.p_hasta, '2027-01-01T06:00:00.000Z');
        data = { eventos: [eventoAuditoria()], siguiente_antes_de_id: null };
      } else if (url.pathname === '/rest/v1/rpc/admin_exportar_bitacora') {
        const cuerpo = JSON.parse(opciones.body);
        protegido.push({ tipo: 'exportacion', cuerpo });
        assert(['pdf', 'xlsx'].includes(cuerpo.p_formato)); assert(!Object.hasOwn(cuerpo, 'p_limite'));
        data = exportacionAuditoria({ formato: cuerpo.p_formato });
      } else if (url.pathname === '/rest/v1/perfiles') {
        assert.equal(url.searchParams.get('select'), 'id,nombre,apellidos,rol_id,activo');
        assert.equal(url.searchParams.get('order'), 'id.asc');
        assert(!url.searchParams.get('select').includes('telefono'));
        data = [{ id: personaAuditoria, nombre: 'Persona', apellidos: 'de prueba', rol_id: 4, activo: false }];
        cabeceras['Content-Range'] = '0-0/1';
      } else throw new Error('Petición no prevista en la prueba: ' + url.pathname);
      return new Response(JSON.stringify(data), { status: 200, headers: cabeceras });
    } },
  });
  try {
    const sesion = await cliente.auth.setSession({ access_token: token, refresh_token: 'token-fabricado-de-prueba' });
    assert.equal(sesion.error, null);
    const api = crearAuditoriaApi(cliente);
    const pagina = await api.consultar(actorAuditoria, filtrosAuditoria, {
      antesDeId: '9007199254740993', signal: new AbortController().signal,
    });
    assert.equal(pagina.eventos[0].actor_nombre, 'Persona de prueba');
    const catalogo = await api.personas(actorAuditoria);
    assert.equal(catalogo[0].activo, false);
    const archivo = await api.exportar(actorAuditoria, filtrosAuditoria, 'xlsx');
    assert.equal(archivo.formato, 'xlsx'); assert.equal(archivo.incluidos, 1);
    const pdf = await api.exportar(actorAuditoria, filtrosAuditoria, 'pdf');
    assert.equal(pdf.formato, 'pdf');
    assert.deepEqual(protegido.filter(item => item.tipo === 'exportacion').map(item => item.cuerpo.p_formato), ['xlsx', 'pdf']);
    assert.equal(protegido.length, 3);
    assert(llamadas.indexOf('/rest/v1/rpc/kaabmap_mfa_estado') < llamadas.indexOf('/rest/v1/perfiles'));
  } finally { await cliente.auth.stopAutoRefresh(); }
});
