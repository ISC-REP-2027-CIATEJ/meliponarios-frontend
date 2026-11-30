export const SEGURIDAD_ROUTE = 'seguridad';

export const rolesPorId = Object.freeze({
  1: 'Administrador general', 2: 'Investigador de consulta',
  3: 'Coordinador de campo', 4: 'Trabajador de campo', 5: 'Cliente',
});

export function errorMfa(error, operacion = 'consultar') {
  const code = error?.code;
  if (code === 'sesion_cambio') return 'La sesión cambió. Vuelve a iniciar sesión antes de continuar.';
  if (error?.status === 429 || ['over_request_rate_limit', 'over_mfa_challenge_rate_limit'].includes(code)) {
    return 'Se hicieron varios intentos. Espera un momento antes de volver a intentarlo.';
  }
  if (['mfa_verification_failed', 'mfa_challenge_expired'].includes(code)) {
    return 'El código no es válido o venció. Escribe el código más reciente de tu autenticador.';
  }
  if (['session_not_found', 'refresh_token_not_found', 'refresh_token_already_used', 'bad_jwt'].includes(code)) {
    return 'La sesión venció. Vuelve a iniciar sesión para verificar tu cuenta.';
  }
  if (operacion === 'verificar') return 'No pudimos confirmar la verificación. Comprueba tu conexión y vuelve a consultar el estado.';
  if (operacion === 'vincular') return 'No pudimos confirmar la vinculación. Vuelve a consultar el estado antes de intentarlo otra vez.';
  if (operacion === 'reiniciar') return 'No pudimos confirmar el reinicio. Vuelve a consultar el estado de la vinculación.';
  return 'No pudimos comprobar la seguridad de tu cuenta. Comprueba tu conexión y vuelve a intentarlo.';
}

export function validarEstadoMfa(estado, assurance) {
  const roleId = estado?.rolId;
  const niveles = ['aal1', 'aal2'];
  if (!Number.isInteger(roleId) || !rolesPorId[roleId] ||
      typeof estado.obligatorio !== 'boolean' || estado.obligatorio !== (roleId === 1) ||
      typeof estado.factorVerificado !== 'boolean' || typeof estado.requiereVerificacion !== 'boolean' ||
      !niveles.includes(estado.aal) || !niveles.includes(assurance?.currentLevel) ||
      !niveles.includes(assurance?.nextLevel) || estado.aal !== assurance.currentLevel ||
      estado.requiereVerificacion !== ((estado.obligatorio || estado.factorVerificado) && estado.aal !== 'aal2') ||
      (estado.factorVerificado && assurance.nextLevel !== 'aal2')) {
    throw new Error('El estado de seguridad no pudo confirmarse. Vuelve a consultar la sesión.');
  }
  return Object.freeze({ roleId, obligatorio: estado.obligatorio, factorVerificado: estado.factorVerificado,
    aal: estado.aal, requiereMfa: (estado.obligatorio && !estado.factorVerificado) || estado.requiereVerificacion ||
      assurance.currentLevel !== assurance.nextLevel });
}

export function codigoTotpValido(code) {
  return typeof code === 'string' && /^[0-9]{6}$/.test(code);
}

// Los proveedores/SDK pueden entregar SVG directo, una data URL o SVG con
// declaración XML/DOCTYPE y referencias locales <use>. Normalizar sin cargar
// recursos externos ni insertar HTML en la página.
export function qrLocal(valor) {
  if (typeof valor !== 'string' || valor.length > 250000) return '';
  let svg = valor.trim();
  // Algunas versiones anteponen otra data URL a la que entrega el servidor.
  for (let vuelta = 0; vuelta < 2 && /^data:/i.test(svg); vuelta++) {
    const match = /^data:image\/svg\+xml((?:;[^,]*)?),([\s\S]*)$/i.exec(svg);
    if (!match) return '';
    const parametros = match[1].toLowerCase().split(';').filter(Boolean);
    if (parametros.some(p => !['utf-8', 'utf8', 'charset=utf-8', 'charset=utf8', 'base64'].includes(p))) return '';
    try {
      svg = parametros.includes('base64')
        ? new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(match[2]), c => c.charCodeAt(0)))
        : match[2].trimStart().startsWith('<') || /^data:/i.test(match[2]) ? match[2] : decodeURIComponent(match[2]);
    } catch { return ''; }
  }
  svg = svg.trim().replace(/^<\?xml\b[^?]*\?>\s*/i, '')
    .replace(/^<!DOCTYPE\s+svg\b[^[>]*>\s*/i, '');
  if (!/^<svg(?:\s|>)/i.test(svg) || !/<\/svg>\s*$/i.test(svg) ||
      /<(?:script|foreignObject|image|iframe|object|embed)\b|\bon\w+\s*=|<!DOCTYPE|<!ENTITY|<\?|@import|\bsrc\s*=/i.test(svg)) return '';
  const enlaces = [...svg.matchAll(/\b(?:xlink:)?href\s*=\s*(["'])(.*?)\1/gi)];
  if (enlaces.some(([, , href]) => !/^#[a-z_][\w:.-]*$/i.test(href)) ||
      [...svg.matchAll(/url\(\s*(["']?)(.*?)\1\s*\)/gi)].some(([, , href]) => !/^#[a-z_][\w:.-]*$/i.test(href))) return '';
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
