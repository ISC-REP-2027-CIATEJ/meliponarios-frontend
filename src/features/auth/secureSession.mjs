import { rolesPorId, errorMfa } from './mfaModel.mjs';

export function crearSesionSegura(cliente, mfa) {
  async function preparar(actor) {
    let acceso;
    try { acceso = await mfa.acceso(actor); }
    catch (error) { throw new Error(errorMfa(error)); }
    const { usuario, seguridad } = acceso;
    const nombre = typeof usuario.user_metadata?.nombre === 'string' ? usuario.user_metadata.nombre.trim() : '';
    const apellidos = typeof usuario.user_metadata?.apellidos === 'string' ? usuario.user_metadata.apellidos.trim() : '';
    const user = { id: usuario.id, email: usuario.email, name: [nombre, apellidos].filter(Boolean).join(' '),
      roleId: seguridad.roleId, roleName: rolesPorId[seguridad.roleId], mfaRequired: seguridad.requiereMfa };
    // No consultar perfiles, reportes ni otros RPC mientras el backend exige MFA.
    if (seguridad.requiereMfa || mfa.verificando(usuario.id)) return { ...user, mfaRequired: true };
    const { data: perfil, error } = await cliente.from('perfiles').select('rol_id, activo, nombre, apellidos, foto_perfil_storage').eq('id', usuario.id).maybeSingle();
    if (error) throw new Error('No se pudo validar tu perfil. Vuelve a consultar tu sesión.');
    if (perfil?.activo === false) {
      throw Object.assign(new Error('Contacta con la administración para revisar el estado de tu cuenta.'), { code: 'ACCOUNT_INACTIVE' });
    }
    if (!perfil || perfil.activo !== true || Number(perfil.rol_id) !== seguridad.roleId) {
      throw new Error('No encontramos un perfil activo con los permisos esperados para esta cuenta.');
    }
    const final = await cliente.auth.getSession();
    if (final.error || final.data?.session?.user?.id !== usuario.id) {
      throw new Error('La sesión cambió. Vuelve a iniciar sesión antes de continuar.');
    }
    const nombreActual = typeof perfil.nombre === 'string' ? perfil.nombre.trim() : nombre;
    const apellidosActuales = typeof perfil.apellidos === 'string' ? perfil.apellidos.trim() : apellidos;
    const foto = typeof perfil.foto_perfil_storage === 'string' &&
      ['jpg', 'png', 'webp'].some(ext => perfil.foto_perfil_storage === 'perfiles/' + usuario.id + '/avatar.' + ext)
      ? perfil.foto_perfil_storage : null;
    return { ...user, name: [nombreActual, apellidosActuales].filter(Boolean).join(' '),
      photoPath: foto, photoVersion: Date.now() };
  }
  return {
    async login(email, password) {
      const { data, error } = await cliente.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      if (error) {
        if (error.code === 'email_not_confirmed') throw new Error('Confirma tu correo antes de iniciar sesión.');
        if (error.code === 'invalid_credentials') throw new Error('El correo o la contraseña no son correctos.');
        throw new Error('No pudimos iniciar sesión. Comprueba tus datos y tu conexión.');
      }
      if (!data?.user?.id) throw new Error('No pudimos confirmar tu sesión. Vuelve a intentarlo.');
      return preparar(data.user.id);
    },
    async getSession() {
      const actual = await cliente.auth.getSession();
      if (actual.error) throw new Error('No pudimos recuperar tu sesión. Vuelve a iniciar sesión.');
      return actual.data?.session ? preparar(actual.data.session.user?.id) : null;
    },
    async logout() {
      const { error } = await cliente.auth.signOut({ scope: 'local' });
      if (error) throw new Error('No pudimos cerrar la sesión. Comprueba tu conexión y vuelve a intentarlo.');
    },
  };
}
