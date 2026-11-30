import { validId } from '../territory/territoryApi.mjs';
export const cancelarLectura = signal => { if (signal?.aborted) throw Object.assign(new Error('Consulta cancelada.'), { name: 'AbortError' }); };
export function errorLectura(error) {
  return new Error(['PGRST202', '42883'].includes(error?.code) ? 'Esta consulta todavía no está disponible. Actualiza o consulta con el responsable del backend.' : error?.code === '42501' ? 'Tu cuenta ya no tiene acceso a estos registros.' : 'No se pudo completar la consulta. Vuelve a actualizar.');
}
export async function leerPaginasRpc(cliente, nombre, args, orden, campoId, signal, filtros = {}) {
  const filas = [], vistos = new Set();
  let total = null;
  while (total === null || filas.length < total) {
    cancelarLectura(signal);
    let query = cliente.rpc(nombre, args, { count: 'exact' });
    for (const [campo, valor] of Object.entries(filtros)) query = query.eq(campo, valor);
    for (const campo of orden) query = query.order(campo, { ascending: true });
    query = query.range(filas.length, filas.length + 99);
    if (signal) query = query.abortSignal(signal);
    const r = await query; cancelarLectura(signal);
    if (r.error) throw errorLectura(r.error);
    if (!Array.isArray(r.data) || !Number.isSafeInteger(r.count) || r.count < 0 || total !== null && total !== r.count ||
        filas.length + r.data.length > r.count || !r.data.length && filas.length < r.count) throw new Error('La respuesta está incompleta o cambió durante la lectura. Actualiza antes de exportar.');
    total = r.count;
    for (const fila of r.data) {
      if (!validId(fila[campoId]) || vistos.has(fila[campoId])) throw new Error('La consulta contiene registros incompletos o repetidos. Actualiza antes de exportar.');
      vistos.add(fila[campoId]); filas.push(fila);
    }
    if (!total) return [];
  }
  return filas;
}
