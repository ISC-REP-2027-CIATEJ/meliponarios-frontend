import { validId } from '../territory/territoryApi.mjs';
export const PERFIL_ROUTE = 'perfil';
export const PERFIL_BUCKET = 'kaabmap-perfiles';
export const MAX_FOTO_PERFIL = 5 * 1024 * 1024;
export const CAMPOS_PERFIL = 'id,nombre,apellidos,telefono,rol_id,activo,foto_perfil_storage';
export function datosPerfil(entrada) {
  const nombre = typeof entrada?.nombre === 'string' ? entrada.nombre.trim() : '';
  const apellidos = typeof entrada?.apellidos === 'string' ? entrada.apellidos.trim() : '';
  const telefono = typeof entrada?.telefono === 'string' ? entrada.telefono.trim() : '';
  if (!nombre || !apellidos) throw new Error('Escribe tu nombre y apellidos.');
  return { nombre, apellidos, telefono: telefono || null };
}
export function rutaAvatarPropia(actor, ruta) {
  return validId(actor) && typeof ruta === 'string' &&
    ['jpg', 'png', 'webp'].some(ext => ruta === 'perfiles/' + actor + '/avatar.' + ext);
}
export function normalizarPerfil(fila, actor) {
  if (!fila || fila.id !== actor || fila.activo !== true || ![1, 2, 3, 4, 5].includes(Number(fila.rol_id)) ||
      typeof fila.nombre !== 'string' || !fila.nombre.trim() || typeof fila.apellidos !== 'string' || !fila.apellidos.trim() ||
      fila.telefono != null && typeof fila.telefono !== 'string' ||
      fila.foto_perfil_storage != null && !rutaAvatarPropia(actor, fila.foto_perfil_storage))
    throw new Error('No se pudo confirmar un perfil propio y activo. Vuelve a consultar tu cuenta.');
  return { id: actor, nombre: fila.nombre.trim(), apellidos: fila.apellidos.trim(), telefono: fila.telefono || '',
    rolId: Number(fila.rol_id), foto: fila.foto_perfil_storage || null };
}
export async function prepararAvatar(archivo) {
  if (!(archivo instanceof Blob) || archivo.size < 1 || archivo.size > MAX_FOTO_PERFIL)
    throw new Error('Selecciona una fotografía de hasta 5 MiB.');
  const b = new Uint8Array(await archivo.slice(0, 12).arrayBuffer());
  let tipo;
  if (b.length >= 3 && b[0] === 255 && b[1] === 216 && b[2] === 255) tipo = { mime: 'image/jpeg', ext: 'jpg' };
  if (b.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((valor, i) => b[i] === valor)) tipo = { mime: 'image/png', ext: 'png' };
  if (b.length >= 12 && String.fromCharCode(...b.slice(0, 4)) === 'RIFF' &&
      String.fromCharCode(...b.slice(8, 12)) === 'WEBP') tipo = { mime: 'image/webp', ext: 'webp' };
  if (!tipo || archivo.type && archivo.type !== tipo.mime) throw new Error('La fotografía debe ser un archivo JPEG, PNG o WebP válido.');
  return { ...tipo, archivo };
}
