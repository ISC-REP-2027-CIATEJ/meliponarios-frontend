import { COLUMNAS_AUDITORIA, criteriosAuditoria, filaAuditoria, NOTA_DETALLE_AUDITORIA } from './auditReportModel.mjs';
import { crearDisenoPdf } from '../reports/reportPdf.mjs';

export async function crearPdfAuditoria(reporte, { signal, fuenteBase64 } = {}) {
  const pdf = await crearDisenoPdf({
    titulo: 'Auditoría de la plataforma', area: 'ADMINISTRACIÓN GENERAL', asunto: 'Acciones registradas en KaabMap',
    sello: reporte.truncado ? 'ARCHIVO PARCIAL' : undefined,
    pie: 'KaabMap · Administración general · Horario de Ciudad de México', signal, fuenteBase64,
  });
  const criterios = criteriosAuditoria(reporte);
  pdf.indicadores([criterios[5], criterios[0]], 2);
  pdf.subtitulo('Filtros y alcance');
  for (const [nombre, valor] of criterios.filter(([nombre]) => !['Eventos incluidos', 'Período'].includes(nombre))) {
    pdf.parrafo(nombre + ': ' + valor);
  }
  await pdf.tabla(COLUMNAS_AUDITORIA, [29, 37, 28, 45, 27, 103], reporte.eventos.map(filaAuditoria),
    { nombre: 'Bitácora', nota: NOTA_DETALLE_AUDITORIA, vacio: 'No hay eventos con los filtros seleccionados.' });
  return pdf.finalizar();
}
