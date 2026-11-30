import { correoCuentaAdmin, datosAltaAdmin, declaracionesCorreo, enlaceCuentaAdmin, idCuentaAdmin, perfilCuentaAdmin } from './adminAccountModel.mjs';

export function createAdminAccountsApi(client, enlaces = {}) {
  async function invoke(action, values) {
    if (!client) throw new Error('Falta configurar la conexión pública de Supabase.');
    let respuesta;
    try { respuesta = await client.functions.invoke('admin-accounts', { body: { ...values, action } }); }
    catch { throw Object.assign(new Error('No se pudo confirmar la operación administrativa. Consulta el estado de la cuenta antes de repetirla.'), { partial: action !== 'detail' }); }
    const { data, error } = respuesta;
    let payload = data;
    if (error?.context && typeof error.context.json === 'function') {
      try { payload = await error.context.json(); } catch { /* La red puede impedir leer el detalle. */ }
    }
    if (error || payload?.ok !== true) {
      const detail = payload?.error;
      const failure = new Error(detail?.code === 'UNKNOWN_ACTION' ? 'La función administrativa desplegada no reconoce esta operación. Revisa su versión con backend.' : detail?.message || 'No se pudo contactar con la función administrativa. Comprueba que admin-accounts esté desplegada y que permita el origen de tu web.');
      failure.code = detail?.code || 'ADMIN_FUNCTION_UNAVAILABLE';
      failure.partial = detail?.partial === true || Boolean(error && !payload && action !== 'detail');
      failure.userId = detail?.userId;
      failure.profileSaved = detail?.profileSaved === true;
      throw failure;
    }
    return payload;
  }
  return {
    detail: userId => invoke('detail', { userId: idCuentaAdmin(userId) }),
    updateProfile: (userId, values) => invoke('profile', { userId: idCuentaAdmin(userId), ...perfilCuentaAdmin(values) }),
    changeEmail: (userId, email, confirmaciones) => invoke('email', { userId: idCuentaAdmin(userId), email: correoCuentaAdmin(email), ...declaracionesCorreo(confirmaciones || {}) }),
    async resetPassword(userId) {
      const resultado = await invoke('reset_password', { userId: idCuentaAdmin(userId) });
      try { return { ...resultado, resetLink: enlaceCuentaAdmin(resultado.resetLink, enlaces) }; }
      catch { throw Object.assign(new Error('El servidor procesó la recuperación, pero no se pudo confirmar su enlace. Consulta con backend antes de repetirla.'), { partial: true }); }
    },
    async create(values) {
      const resultado = await invoke('create', datosAltaAdmin(values));
      try {
        if (!resultado.user?.id) throw new Error('Respuesta incompleta');
        idCuentaAdmin(resultado.user.id);
        return { ...resultado, setupLink: enlaceCuentaAdmin(resultado.setupLink, enlaces) };
      } catch { throw Object.assign(new Error('El alta fue procesada, pero no se pudo confirmar el enlace de configuración. Actualiza la lista antes de repetir el alta.'), { partial: true, userId: resultado.user?.id }); }
    },
  };
}
