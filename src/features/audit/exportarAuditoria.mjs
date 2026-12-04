import { cambiosEvento, nombreAccion, nombreEntidad, valorCambio } from './auditModel.mjs';
import { instanteVisible } from '../visits/fechasVisita.mjs';
import { cancelarLectura } from '../reports/rpcPages.mjs';

export const COLUMNAS_AUDITORIA = Object.freeze([
  'Evento', 'Fecha y hora (CDMX)', 'Fecha y hora (UTC)', 'Responsable', 'Rol',
  'Acción', 'Tipo de registro', 'Registro', 'Origen', 'Descripción',
  'Valores anteriores', 'Valores nuevos', 'Referencia del registro', 'Referencia del meliponario',
]);
export function filaAuditoria(evento) {
  const cambios = cambiosEvento(evento);
  const valores = lado => cambios.map(cambio => cambio.etiqueta + ': ' +
    valorCambio(cambio[lado], cambio[lado === 'anterior' ? 'tieneAnterior' : 'tieneNuevo'])).join('\n');
  return [evento.id, instanteVisible(evento.ocurrido_en), evento.ocurrido_en, evento.actor_nombre, evento.actor_rol,
    nombreAccion(evento.accion), nombreEntidad(evento.tabla), evento.registro_etiqueta,
    evento.origen || 'Sin origen registrado', evento.descripcion, valores('anterior'), valores('nuevo'),
    evento.registro_id || '', evento.meliponario_id || ''];
}
export function celdaCsv(valor) {
  let cadena = String(valor ?? '');
  // El CSV se abre como texto incluso si un nombre o descripción parece una fórmula.
  if (/^[\s\uFEFF]*[=+\-@]/.test(cadena) || /^[\t\r\n]/.test(cadena)) cadena = "'" + cadena;
  return '"' + cadena.replaceAll('"', '""') + '"';
}
export function contenidoCsvAuditoria(reporte) {
  const cabecera = [...COLUMNAS_AUDITORIA, 'Período desde (CDMX)', 'Período hasta (CDMX)',
    'Exportación', 'Generado en (UTC)', 'Incluidos', 'Coincidentes', 'Exportación parcial'];
  const filas = reporte.eventos.map(evento => [...filaAuditoria(evento), reporte.consulta.inicio, reporte.consulta.fin,
    reporte.exportacionId, reporte.generadoEn, reporte.incluidos, reporte.total, reporte.truncado ? 'Sí' : 'No']);
  return '\uFEFF' + [cabecera, ...filas].map(fila => fila.map(celdaCsv).join(',')).join('\r\n') + '\r\n';
}
const celda = (valor, extra = {}) => ({ type: String, value: String(valor ?? ''), wrap: true, ...extra });
export function hojasAuditoria(reporte) {
  const verde = '#164B36';
  const cabecera = textos => textos.map(valor => celda(valor, { backgroundColor: verde, color: '#FFFFFF', fontWeight: 'bold' }));
  const criterios = [
    ['Reporte', 'Auditoría de KaabMap'], ['Exportación', reporte.exportacionId],
    ['Generado en (UTC)', reporte.generadoEn], ['Zona de las fechas', 'America/Mexico_City'],
    ['Desde (incluido)', reporte.consulta.inicio], ['Hasta (incluido)', reporte.consulta.fin],
    ['Tipo de registro', reporte.consulta.tabla ? nombreEntidad(reporte.consulta.tabla) : 'Todos'],
    ['Responsable (referencia)', reporte.consulta.actorId || 'Todos'],
    ['Acción', reporte.consulta.accion ? nombreAccion(reporte.consulta.accion) : 'Todas'],
    ['Registros incluidos', reporte.incluidos], ['Registros coincidentes', reporte.total],
    ['Máximo por exportación', reporte.maximo], ['Exportación parcial', reporte.truncado ? 'Sí' : 'No'],
  ];
  const valores = reporte.eventos.map(filaAuditoria);
  if (valores.some(fila => fila.some(valor => String(valor ?? '').length > 32767)))
    throw new Error('Un cambio supera el espacio de una celda de Excel. Descarga el reporte en CSV para conservarlo completo.');
  return [
    { name: 'Consulta', columns: [{ width: 30 }, { width: 70 }],
      data: [cabecera(['Criterio', 'Valor']), ...criterios.map(fila => fila.map(valor => celda(valor)))] },
    { name: 'Bitácora', columns: COLUMNAS_AUDITORIA.map((_, i) => ({ width: [3, 7, 9, 10, 11].includes(i) ? 40 : 27 })),
      data: [cabecera(COLUMNAS_AUDITORIA), ...valores.map(fila => fila.map(valor => celda(valor)))] },
  ];
}
export async function crearArchivoAuditoria(reporte) {
  if (reporte.formato === 'csv') return new Blob([contenidoCsvAuditoria(reporte)], { type: 'text/csv;charset=utf-8' });
  if (reporte.formato !== 'xlsx') throw new Error('Elige CSV o Excel.');
  const { default: escribir } = await import('write-excel-file/universal');
  return escribir(hojasAuditoria(reporte)).toBlob();
}
export function nombreArchivoAuditoria(reporte) {
  return 'KaabMap_auditoria_' + reporte.generadoEn.replaceAll(/[^0-9]/g, '').slice(0, 14) + '.' + reporte.formato;
}
export async function descargarAuditoria(reporte, autorizar, signal) {
  cancelarLectura(signal); await autorizar(); cancelarLectura(signal);
  const archivo = await crearArchivoAuditoria(reporte);
  cancelarLectura(signal); await autorizar(); cancelarLectura(signal);
  const url = URL.createObjectURL(archivo), enlace = document.createElement('a');
  try {
    enlace.href = url; enlace.download = nombreArchivoAuditoria(reporte);
    document.body.append(enlace); enlace.click();
  } finally {
    enlace.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}
