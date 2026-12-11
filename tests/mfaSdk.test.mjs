import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { crearMfaApi } from '../src/features/auth/mfaApi.mjs';
import { crearSesionSegura } from '../src/features/auth/secureSession.mjs';

test('contrato con el SDK instalado: alta, QR, reto, verificación, renovación y perfil', async () => {
  // Proveedor HTTP completamente simulado. Ninguna petición sale de este adaptador.
  const actor = '00000000-0000-4000-8000-000000000001';
  const factorId = '00000000-0000-4000-8000-000000000002';
  let aal = 'aal1';
  const factores = [], llamadas = [];
  const base64 = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const token = () => base64({ alg: 'HS256', typ: 'JWT' }) + '.' + base64({ sub: actor,
    aud: 'authenticated', role: 'authenticated', aal, exp: Math.floor(Date.now() / 1000) + 3600 }) + '.' + Buffer.alloc(32).toString('base64url');
  const user = () => ({ id: actor, aud: 'authenticated', role: 'authenticated', email: 'sdk@kaabmap.test',
    app_metadata: {}, user_metadata: { nombre: 'Prueba' }, created_at: '2026-01-01T00:00:00Z', factors: structuredClone(factores) });
  const session = () => ({ access_token: token(), refresh_token: 'refresh-de-demostracion', token_type: 'bearer', expires_in: 3600, user: user() });
  const cliente = createClient('https://mfa-sdk.invalid', 'clave-publica-de-demostracion', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: async (input, options = {}) => {
      const url = new URL(typeof input === 'string' ? input : input.url);
      const ruta = url.pathname;
      llamadas.push(ruta);
      let respuesta;
      if (ruta === '/auth/v1/user') respuesta = user();
      else if (ruta === '/auth/v1/factors') {
        const body = JSON.parse(options.body);
        assert.equal(body.factor_type, 'totp');
        assert.equal(body.friendly_name, 'KaabMap web');
        factores.push({ id: factorId, friendly_name: body.friendly_name, factor_type: 'totp', status: 'unverified' });
        respuesta = { id: factorId, type: 'totp', totp: { secret: 'JBSWY3DPEHPK3PXP',
          qr_code: '<?xml version="1.0"?><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd"><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><rect id="pixel" width="20" height="20" fill="#000"/></defs><use xlink:href="#pixel"/></svg>' } };
      } else if (ruta.endsWith('/challenge')) respuesta = { id: 'reto-sdk', type: 'totp', expires_at: Math.floor(Date.now() / 1000) + 60 };
      else if (ruta.endsWith('/verify')) {
        const body = JSON.parse(options.body);
        assert.equal(body.code, '012345'); assert.equal(body.challenge_id, 'reto-sdk');
        factores[0].status = 'verified'; aal = 'aal2'; respuesta = session();
      } else if (ruta === '/auth/v1/token') {
        assert.equal(url.searchParams.get('grant_type'), 'refresh_token'); respuesta = session();
      } else if (ruta === '/rest/v1/rpc/kaabmap_mfa_estado') respuesta = { rolId: 1, obligatorio: true,
        factorVerificado: factores.some(f => f.status === 'verified'), aal, requiereVerificacion: aal !== 'aal2' };
      else if (ruta === '/rest/v1/perfiles') {
        assert.equal(aal, 'aal2'); respuesta = [{ rol_id: 1, activo: true }];
      } else throw new Error('Petición no prevista en la prueba del SDK: ' + ruta);
      return new Response(JSON.stringify(respuesta), { status: 200, headers: { 'Content-Type': 'application/json' } });
    } },
  });
  try {
    const inicial = await cliente.auth.setSession(session());
    assert.equal(inicial.error, null);
    const mfa = crearMfaApi(cliente, null), sesionSegura = crearSesionSegura(cliente, mfa);
    assert.equal((await sesionSegura.getSession()).mfaRequired, true);
    assert.equal(llamadas.includes('/rest/v1/perfiles'), false);
    const alta = await mfa.iniciar(actor);
    assert.equal(alta.fase, 'vinculando');
    assert(alta.qr.startsWith('data:image/svg+xml;charset=utf-8,'));
    assert(alta.qr.includes('%23'));
    const factoresSdk = await cliente.auth.mfa.listFactors();
    assert.equal(factoresSdk.data.all.length, 1);
    assert.equal(factoresSdk.data.totp.length, 0);
    assert.equal((await mfa.verificar(actor, factorId, '012345')).fase, 'activa');
    assert.equal((await sesionSegura.getSession()).mfaRequired, false);
    assert(llamadas.indexOf('/auth/v1/token') < llamadas.indexOf('/rest/v1/perfiles'));
  } finally { await cliente.auth.stopAutoRefresh(); }
});
