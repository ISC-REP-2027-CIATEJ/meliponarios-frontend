import { COLUMNAS_AUDITORIA, criteriosAuditoria, filaAuditoria, NOTA_DETALLE_AUDITORIA } from './auditReportModel.mjs';
import { cancelarLectura } from '../reports/rpcPages.mjs';
import { tablaExcel, tituloExcel } from '../reports/reportExcel.mjs';

export { COLUMNAS_AUDITORIA, filaAuditoria } from './auditReportModel.mjs';
export function hojasAuditoria(reporte) {
  const criterios = [['Reporte', 'Auditoría de KaabMap'], ...criteriosAuditoria(reporte), ['Detalle', NOTA_DETALLE_AUDITORIA]];
  const anchos = [26, 34, 24, 42, 25, 80];
  return [
    { sheet: 'Consulta', showGridLines: false, columns: [{ width: 26 }, { width: 94 }],
      data: [tituloExcel('KaabMap · Administración general', 2), ...tablaExcel(['Criterio', 'Valor'], criterios, [26, 94])] },
    { sheet: 'Bitácora', showGridLines: false, orientation: 'landscape', stickyRowsCount: 2,
      columns: anchos.map(width => ({ width })), data: [tituloExcel('Bitácora de auditoría', anchos.length),
        ...tablaExcel(COLUMNAS_AUDITORIA, reporte.eventos.map(filaAuditoria), anchos)] },
  ];
}
export async function crearArchivoAuditoria(reporte, { signal, fuenteBase64 } = {}) {
  cancelarLectura(signal);
  if (reporte.formato === 'pdf') {
    const { crearPdfAuditoria } = await import('./pdfAuditoria.mjs');
    return crearPdfAuditoria(reporte, { signal, fuenteBase64 });
  }
  if (reporte.formato !== 'xlsx') throw new Error('Elige PDF o Excel.');
  const { default: escribir } = await import('write-excel-file/universal');
  cancelarLectura(signal);
  return escribir(hojasAuditoria(reporte)).toBlob();
}
export function nombreArchivoAuditoria(reporte) {
  return 'KaabMap_auditoria_' + reporte.generadoEn.replaceAll(/[^0-9]/g, '').slice(0, 14) + '.' + reporte.formato;
}
export async function descargarAuditoria(reporte, autorizar, signal) {
  cancelarLectura(signal); await autorizar(); cancelarLectura(signal);
  const archivo = await crearArchivoAuditoria(reporte, { signal });
  cancelarLectura(signal); await autorizar(); cancelarLectura(signal);
  const url = URL.createObjectURL(archivo), enlace = document.createElement('a');
  try {
    enlace.href = url; enlace.download = nombreArchivoAuditoria(reporte);
    document.body.append(enlace); enlace.click();
  } finally {
    enlace.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}
