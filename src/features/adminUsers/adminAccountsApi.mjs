import { correoCuentaAdmin, datosAltaAdmin, declaracionesCorreo, enlaceCuentaAdmin, idCuentaAdmin, perfilCuentaAdmin } from './adminAccountModel.mjs';

const erroresHttp = {
  401: ['AUTH_REQUIRED', 'La sesión administrativa no es válida. Vuelve a iniciar sesión y verifica el segundo factor.'],
  403: ['ADMIN_ACCESS_DENIED', 'La función administrativa denegó el acceso a tu cuenta.'],
  404: ['ADMIN_FUNCTION_UNAVAILABLE', 'No se encontró la función admin-accounts en este entorno.'],
};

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
      const status = error?.context?.status;
      const [codigo, mensaje] = erroresHttp[status] || ['ADMIN_FUNCTION_UNAVAILABLE', status >= 500
        ? 'La función administrativa devolvió un fallo de servicio.'
        : 'No se pudo contactar con la función administrativa. Comprueba que admin-accounts esté desplegada y que permita el origen de tu web.'];
      const incierta = action !== 'detail' && (status >= 500 || Boolean(error && !status && !detail));
      const failure = new Error(detail?.code === 'UNKNOWN_ACTION' ? 'La función administrativa desplegada no reconoce esta operación. Revisa su versión con backend.' : detail?.message || mensaje);
      failure.code = detail?.code || codigo;
      failure.partial = detail?.partial === true || incierta;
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
