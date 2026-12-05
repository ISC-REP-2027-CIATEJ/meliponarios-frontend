import { createClient } from '@supabase/supabase-js';
export const actorPerfil = '00000000-0000-4000-8000-000000000101';
export const otroPerfil = '00000000-0000-4000-8000-000000000102';
export const pngPerfil = () => new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0])], { type: 'image/png' });
export async function clientePerfil(opciones = {}) {
  const state = { actor: actorPerfil, rol: 5, activo: true, factor: false, aal: 'aal1',
    fotoExiste: false, falloDatos: false, falloFoto: false, cambioTrasSubir: false, ...opciones };
  state.perfil = { id: actorPerfil, nombre: 'Nombre actual', apellidos: 'Apellido actual', telefono: '9990001234',
    rol_id: state.rol, activo: state.activo, foto_perfil_storage: null };
  const llamadas = [], base64 = valor => Buffer.from(JSON.stringify(valor)).toString('base64url');
  const user = () => ({ id: state.actor, aud: 'authenticated', role: 'authenticated', email: 'perfil@kaabmap.test',
    app_metadata: {}, user_metadata: { nombre: 'Nombre anterior', apellidos: 'Apellido anterior' },
    created_at: '2026-01-01T00:00:00Z' });
  const token = base64({ alg: 'HS256', typ: 'JWT' }) + '.' + base64({ sub: actorPerfil, role: 'authenticated',
    aud: 'authenticated', aal: state.aal, exp: Math.floor(Date.now() / 1000) + 3600 }) + '.' + Buffer.alloc(32).toString('base64url');
  const cliente = createClient('https://perfil-sdk.invalid', 'clave-publica-fabricada-para-pruebas', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: async (input, options = {}) => {
      const url = new URL(typeof input === 'string' ? input : input.url);
      if (url.hostname !== 'perfil-sdk.invalid') throw new Error('No se permite conexión externa en las pruebas.');
      const metodo = options.method || 'GET';
      const cuerpo = typeof options.body === 'string' ? JSON.parse(options.body) : options.body;
      llamadas.push({ url, metodo, cuerpo, options });
      const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
      if (url.pathname === '/auth/v1/user') return json(user());
      if (url.pathname === '/rest/v1/rpc/kaabmap_mfa_estado') {
        if (!state.activo) return json({ code: '42501', message: 'Cuenta inactiva' }, 403);
        return json({ rolId: state.rol, obligatorio: state.rol === 1, factorVerificado: state.factor, aal: state.aal,
          requiereVerificacion: (state.rol === 1 || state.factor) && state.aal !== 'aal2' });
      }
      if (url.pathname === '/rest/v1/perfiles') {
        if (url.searchParams.get('id') !== 'eq.' + actorPerfil) throw new Error('Consulta a una cuenta ajena.');
        if (metodo === 'PATCH') {
          Object.assign(state.perfil, cuerpo);
          if (state.falloDatos) throw new TypeError('Simulación: respuesta de escritura perdida');
          return json(state.perfil);
        }
        return json([state.perfil]);
      }
      if (url.pathname.startsWith('/storage/v1/object/kaabmap-perfiles/perfiles/' + actorPerfil + '/avatar.')) {
        if (metodo === 'POST') {
          state.fotoExiste = true;
          if (state.cambioTrasSubir) state.actor = otroPerfil;
          return json({ Key: url.pathname.split('/object/')[1], Id: otroPerfil });
        }
        if (metodo === 'GET') return new Response(pngPerfil(), { status: 200, headers: { 'Content-Type': 'image/png' } });
        throw new Error('Operación de Storage no prevista: ' + metodo);
      }
      if (url.pathname === '/rest/v1/rpc/actualizar_mi_foto_perfil') {
        if (state.falloFoto || !state.fotoExiste) return json({ code: '23514', message: 'Primero sube el archivo' }, 400);
        state.perfil.foto_perfil_storage = cuerpo.p_ruta_storage;
        return json(cuerpo.p_ruta_storage);
      }
      if (url.pathname === '/rest/v1/rpc/quitar_mi_foto_perfil') {
        state.perfil.foto_perfil_storage = null; return json(null);
      }
      throw new Error('Petición no prevista: ' + url.pathname);
    } },
  });
  const resultado = await cliente.auth.setSession({ access_token: token, refresh_token: 'refresh-fabricado-para-pruebas' });
  if (resultado.error) throw resultado.error;
  return { cliente, state, llamadas, user, cerrar: () => cliente.auth.stopAutoRefresh() };
}
