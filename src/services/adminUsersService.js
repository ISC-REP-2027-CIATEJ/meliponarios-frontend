import { createAdminAccountsApi } from '../features/adminUsers/adminAccountsApi.mjs';
import { supabase, comprobarConfiguracion } from '../lib/supabase';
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
export function restablecerPasswordCuentaAdmin(id) { comprobarConfiguracion(); return accounts.resetPassword(id); }
export function crearCuentaAdmin(values) { comprobarConfiguracion(); return accounts.create(values); }
