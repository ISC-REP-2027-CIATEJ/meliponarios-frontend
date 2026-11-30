import { validId } from '../territory/territoryApi.mjs';

// La RPC comprueba el perfil activo en el servidor sin leer perfiles antes de MFA.
export async function autorizarReporte(cliente, actor, rol) {
  if (!cliente || !validId(actor) || ![1, 2, 3, 4].includes(rol)) throw new Error('Inicia sesión con la cuenta del reporte.');
  const sesion = await cliente.auth.getUser();
  if (sesion.error || sesion.data?.user?.id !== actor) throw new Error('La sesión cambió. Vuelve a iniciar sesión antes de continuar.');
  const { data, error } = await cliente.rpc('kaabmap_mfa_estado');
  if (error) throw new Error('No se pudo comprobar el acceso de tu cuenta. Actualiza tu sesión.');
  if (!data || Number(data.rolId) !== rol || !['aal1', 'aal2'].includes(data.aal) ||
      ['obligatorio', 'factorVerificado', 'requiereVerificacion'].some(campo => typeof data[campo] !== 'boolean') ||
      data.obligatorio !== (rol === 1)) throw new Error('La cuenta ya no tiene acceso a este reporte.');
  const requiere = (rol === 1 || data.factorVerificado) && data.aal !== 'aal2';
  if (data.requiereVerificacion !== requiere) throw new Error('No se pudo validar el nivel de seguridad de la sesión.');
  if (requiere) throw new Error('Completa la verificación de dos pasos antes de abrir o descargar este reporte.');
}
