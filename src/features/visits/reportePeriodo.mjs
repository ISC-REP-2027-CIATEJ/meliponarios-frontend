import { fechaValida, fechaVisible, sumarDias } from './fechasVisita.mjs';
import { cancelarLectura, leerPaginasRpc } from '../reports/rpcPages.mjs';

export function lunesSemana(fecha) {
  if (!fechaValida(fecha)) throw new Error('Selecciona una fecha válida.');
  return sumarDias(fecha, -((new Date(fecha + 'T12:00:00Z').getUTCDay() + 6) % 7));
}
export const nombreSemana = lunes => fechaVisible(lunes) + ' al ' + fechaVisible(sumarDias(lunes, 6));
export function tramosCalendario(inicio, fin) {
  if (!fechaValida(inicio) || !fechaValida(fin) || fin < inicio || (Date.parse(fin) - Date.parse(inicio)) / 86400000 > 365) throw new Error('Elige un período de hasta un año (366 días).');
  const tramos = [];
  for (let desde = inicio; desde <= fin;) {
    const hasta = sumarDias(desde, 62) < fin ? sumarDias(desde, 62) : fin;
    tramos.push({ inicio: desde, fin: hasta }); desde = sumarDias(hasta, 1);
  }
  return tramos;
}
export async function leerCalendarioReporte(cliente, nombre, inicio, fin, signal) {
  const todas = [], ids = new Set();
  for (const tramo of tramosCalendario(inicio, fin)) {
    cancelarLectura(signal);
    const filas = await leerPaginasRpc(cliente, nombre, { p_fecha_inicio: tramo.inicio, p_fecha_fin: tramo.fin }, ['fecha_programada', 'asignacion_id'], 'asignacion_id', signal);
    for (const fila of filas) {
      if (ids.has(fila.asignacion_id) || !fechaValida(fila.fecha_programada) || fila.fecha_programada < tramo.inicio || fila.fecha_programada > tramo.fin) throw new Error('Las visitas cambiaron durante la consulta o están incompletas. Actualiza el reporte.');
      ids.add(fila.asignacion_id); todas.push(fila);
    }
  }
  return todas;
}
export function serieSemanal(filas, consulta) {
  const grupos = new Map();
  if (consulta?.inicio && consulta?.fin) {
    for (let lunes = lunesSemana(consulta.inicio); lunes <= consulta.fin; lunes = sumarDias(lunes, 7)) grupos.set(lunes, 0);
  }
  for (const fila of filas) {
    const fecha = Object.hasOwn(fila, 'fechaProgramada') ? fila.fechaProgramada : fechaValida(fila.fecha) ? fila.fecha : null;
    if (!fecha || fila.estadoAsignacion === 'cancelada' || consulta?.inicio && (fecha < consulta.inicio || fecha > consulta.fin)) continue;
    const lunes = lunesSemana(fecha); grupos.set(lunes, (grupos.get(lunes) || 0) + 1);
  }
  return [...grupos].sort(([a], [b]) => a.localeCompare(b)).map(([id, total]) => ({ id, nombre: nombreSemana(id), total }));
}
