import { COLUMNAS_AUDITORIA, criteriosAuditoria, filaAuditoria, NOTA_DETALLE_AUDITORIA } from './auditReportModel.mjs';
import { cancelarLectura } from '../reports/rpcPages.mjs';

export { COLUMNAS_AUDITORIA, filaAuditoria } from './auditReportModel.mjs';
const celda = (valor, extra = {}) => ({ type: String, value: String(valor ?? ''), wrap: true, verticalAlignment: 'top', ...extra });
export function hojasAuditoria(reporte) {
  const verde = '#164B36';
  const cabecera = textos => textos.map(valor => celda(valor, { backgroundColor: verde, textColor: '#FFFFFF', fontWeight: 'bold', height: 32 }));
  const criterios = [['Reporte', 'Auditoría de KaabMap'], ...criteriosAuditoria(reporte), ['Detalle', NOTA_DETALLE_AUDITORIA]];
  const anchos = [25, 34, 23, 40, 24, 82];
  const valores = reporte.eventos.map(filaAuditoria);
  const altura = fila => 12 + Math.max(2, ...fila.map((valor, i) => String(valor).split('\n')
    .reduce((lineas, linea) => lineas + Math.max(1, Math.ceil(Array.from(linea).length / (anchos[i] - 3))), 0))) * 14;
  return [
    { sheet: 'Consulta', showGridLines: false, columns: [{ width: 30 }, { width: 85 }],
      data: [cabecera(['Criterio', 'Valor']), ...criterios.map(fila => fila.map(valor => celda(valor, { height: 42 })))] },
    { sheet: 'Bitácora', showGridLines: false, orientation: 'landscape', stickyRowsCount: 1,
      columns: anchos.map(width => ({ width })), data: [cabecera(COLUMNAS_AUDITORIA),
        ...valores.map((fila, indice) => fila.map(valor => celda(valor, { height: altura(fila),
          backgroundColor: indice % 2 ? '#EFF5EC' : '#FFFFFF' })))],
    },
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
