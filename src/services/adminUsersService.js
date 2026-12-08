import { createAdminAccountsApi } from '../features/adminUsers/adminAccountsApi.mjs';
import { supabase, comprobarConfiguracion, recuperacionPassword } from '../lib/supabase';
import { createAdminUsersApi } from '../features/adminUsers/adminUsersApi.mjs';

const api = createAdminUsersApi(supabase);

export function listarUsuariosAdmin(actor, options) {
  comprobarConfiguracion();
  return api.listUsers(actor, options);
}

export function cargarFotosDirectorio(actor, visible, receive, options) {
  comprobarConfiguracion();
  return api.loadProfilePhotos(actor, visible, receive, options);
}

export function adminCambiarRolUsuario(userId, roleId) {
  comprobarConfiguracion();
  return api.changeRole(userId, roleId);
}

export function adminCambiarEstadoUsuario(userId, active) {
  comprobarConfiguracion();
  return api.changeStatus(userId, active);
}

const accounts = createAdminAccountsApi(supabase, {
  authOrigin: import.meta.env.VITE_SUPABASE_URL ? new URL(import.meta.env.VITE_SUPABASE_URL).origin : '',
  appOrigin: window.location.origin,
});
export function obtenerCuentaAdmin(id) { comprobarConfiguracion(); return accounts.detail(id); }
export function guardarDatosCuentaAdmin(id, values) { comprobarConfiguracion(); return accounts.updateProfile(id, values); }
export function cambiarCorreoCuentaAdmin(id, email, confirmaciones) { comprobarConfiguracion(); return accounts.changeEmail(id, email, confirmaciones); }
// Envía el correo estándar de recuperación de Supabase Auth al titular. No abre
// ni cambia ninguna sesión: el titular define su contraseña desde su enlace.
export async function enviarRecuperacionCuentaAdmin(id, correoMostrado) {
  comprobarConfiguracion();
  const { user } = await accounts.detail(id);
  const correo = (user?.email || '').trim().toLowerCase();
  if (!correo) throw new Error('Esta cuenta no tiene un correo de acceso registrado.');
  if (correo !== (correoMostrado || '').trim().toLowerCase()) {
    throw Object.assign(new Error('El correo de esta cuenta cambió mientras el formulario estaba abierto. Vuelve a abrir la cuenta antes de enviar la recuperación.'), { code: 'STALE_EMAIL' });
  }
  await recuperacionPassword.solicitar(correo);
  return { email: correo, message: 'Se solicitó el envío del correo de recuperación a ' + correo + '.' };
}
export function crearCuentaAdmin(values) { comprobarConfiguracion(); return accounts.create(values); }
