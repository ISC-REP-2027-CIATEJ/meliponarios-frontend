function textoSeguro(valor) {
  return String(valor ?? '')
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[token omitido]')
    .replace(/\b(?:sb_secret_|sb_publishable_|sk-proj-)[A-Za-z0-9_-]+\b/g, '[clave omitida]')
    .replace(/((?:access_token|refresh_token|apikey|authorization)\s*[:=]\s*)[^\s,;]+/gi, '$1[omitido]')
    .split('').filter(caracter => caracter.charCodeAt(0) >= 32 || '\n\r\t'.includes(caracter)).join('').slice(0, 1200);
}
export function errorAuditoria(error, operacion, status) {
  const codigo = /^[A-Z0-9_]{1,24}$/.test(error?.code || '') ? error.code
    : Number.isInteger(status) && status > 0 ? 'HTTP_' + status : 'SIN_RESPUESTA';
  let mensaje = 'El servidor no pudo completar ' + (operacion === 'admin_exportar_bitacora' ? 'la exportación' : 'la consulta') + ' (código ' + codigo + ').';
  if (codigo === '42501') mensaje = 'El backend no autorizó esta operación. Revisa el detalle del error y el acceso de la cuenta.';
  if (['PGRST202', '42883'].includes(codigo)) mensaje = 'La función de auditoría requerida no está disponible en el servidor.';
  return Object.assign(new Error(mensaje), { code: codigo, diagnostico: {
    codigo, operacion, mensaje: textoSeguro(error?.message || 'No se recibió una respuesta válida del servidor.'),
  } });
}
