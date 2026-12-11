import { supabase, comprobarConfiguracion, supabaseConfigurado } from '../lib/supabase';
import { registrarCuenta } from '../features/auth/accountRegistration.mjs';
import { crearMfaApi } from '../features/auth/mfaApi.mjs';
import { crearSesionSegura } from '../features/auth/secureSession.mjs';

export const hasBackend = supabaseConfigurado;
export const mfaApi = supabase ? crearMfaApi(supabase) : null;
const sesion = supabase ? crearSesionSegura(supabase, mfaApi) : null;

export async function register(datos) {
  comprobarConfiguracion();
  return registrarCuenta(supabase, datos, window.location);
}

export async function login(email, password) {
  comprobarConfiguracion();
  return sesion.login(email, password);
}

export async function getSession() {
  if (!supabase) return null;
  comprobarConfiguracion();
  return sesion.getSession();
}

export async function logout() {
  comprobarConfiguracion();
  return sesion.logout();
}
