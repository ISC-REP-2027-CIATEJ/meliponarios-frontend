import { versionesRegistro } from '../auth/accountRegistration.mjs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const nuevaCuentaAdmin = () => ({ nombre: '', apellidos: '', telefono: '', email: '', roleId: '', active: true,
  emailVerified: false, consentConfirmed: false, termsVersion: versionesRegistro.terminos, privacyVersion: versionesRegistro.privacidad });

function texto(value, nombre, max) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw new Error(`Revisa el campo ${nombre}.`);
  return value.trim();
}
export function idCuentaAdmin(value) {
  if (typeof value !== 'string' || !UUID.test(value)) throw new Error('Selecciona una cuenta válida.');
  return value;
}
export function correoCuentaAdmin(value) {
  const email = texto(value, 'correo electrónico', 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Escribe un correo electrónico válido.');
  return email;
}
export function perfilCuentaAdmin(values) {
  const telefono = typeof values.telefono === 'string' ? values.telefono.trim() : values.telefono == null ? '' : null;
  if (telefono === null || telefono.length > 25 || telefono && (!/^\+?[\d\s()-]+$/.test(telefono) || !/^\d{10,15}$/.test(telefono.replace(/\D/g, '')))) {
    throw new Error('Escribe un teléfono de 10 a 15 dígitos o deja el campo vacío.');
  }
  return { nombre: texto(values.nombre, 'nombre', 150), apellidos: texto(values.apellidos, 'apellidos', 150), telefono: telefono || null };
}
export function declaracionesCorreo(values) {
  if (values.emailVerified !== true) throw new Error('Confirma que verificaste el control del correo de esta persona.');
  return { emailVerified: true };
}
export function datosAltaAdmin(values) {
  const perfil = perfilCuentaAdmin(values), email = correoCuentaAdmin(values.email);
  const roleId = Number(values.roleId);
  if (![1, 2, 3, 4, 5].includes(roleId)) throw new Error('Selecciona un rol válido.');
  if (typeof values.active !== 'boolean') throw new Error('Selecciona un estado inicial válido.');
  declaracionesCorreo(values);
  if (values.consentConfirmed !== true) throw new Error('Confirma que tienes constancia de la aceptación de términos y del aviso de privacidad de la persona.');
  return { ...perfil, email, roleId, active: values.active, emailVerified: true, consentConfirmed: true,
    termsVersion: texto(values.termsVersion, 'versión de términos', 40), privacyVersion: texto(values.privacyVersion, 'versión del aviso de privacidad', 40) };
}

// Los enlaces son credenciales temporales. Validar sin abrirlos, canjearlos ni
// incorporarlos a la URL de administración. Solo se conservan en el diálogo.
export function enlaceCuentaAdmin(value, { authOrigin, appOrigin } = {}) {
  if (typeof value !== 'string' || value.length > 12000) throw new Error('El servidor no devolvió un enlace de recuperación válido.');
  let url;
  try { url = new URL(value); } catch { throw new Error('El servidor no devolvió un enlace de recuperación válido.'); }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.username || url.password || !(url.protocol === 'https:' || local && url.protocol === 'http:') ||
      ![authOrigin, appOrigin].filter(Boolean).includes(url.origin) ||
      !(url.origin === authOrigin && /^\/auth\/v1\/verify\/?$/.test(url.pathname) || url.origin === appOrigin && /^\/reset-password\/?$/.test(url.pathname))) {
    throw new Error('El servidor devolvió un enlace de recuperación con una dirección inesperada. Consulta con backend.');
  }
  return url.href;
}
