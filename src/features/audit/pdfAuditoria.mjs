import { COLUMNAS_AUDITORIA, criteriosAuditoria, filaAuditoria, NOTA_DETALLE_AUDITORIA } from './auditReportModel.mjs';
import { cancelarLectura } from '../reports/rpcPages.mjs';

async function cargarFuente(signal) {
  const respuesta = await fetch(new URL('../research/assets/DejaVuSans.ttf', import.meta.url), { signal });
  if (!respuesta.ok) throw new Error('No se pudo cargar la tipografía del reporte. Vuelve a intentar.');
  const bytes = new Uint8Array(await respuesta.arrayBuffer());
  let texto = '';
  for (let i = 0; i < bytes.length; i += 8192) texto += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(texto);
}
export async function crearPdfAuditoria(reporte, { signal, fuenteBase64 } = {}) {
  cancelarLectura(signal);
  const [{ jsPDF }, fuente] = await Promise.all([import('jspdf'), fuenteBase64 ? Promise.resolve(fuenteBase64) : cargarFuente(signal)]);
  cancelarLectura(signal);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true, putOnlyUsedFonts: true });
  doc.addFileToVFS('KaabMap.ttf', fuente); doc.addFont('KaabMap.ttf', 'KaabMap', 'normal'); doc.setFont('KaabMap');
  doc.setLineHeightFactor(1.35);
  doc.setProperties({ title: 'Auditoría de la plataforma', subject: 'Acciones registradas en KaabMap', author: 'KaabMap' });
  const margen = 14, ancho = 269, limite = 191, verde = '#145B42';
  const anchos = [27, 37, 26, 44, 26, 109];
  const criterios = criteriosAuditoria(reporte);
  let y = 34;
  function texto(valor, x, arriba, size = 8, color = '#264E3B') {
    doc.setFontSize(size); doc.setTextColor(color); doc.text(valor, x, arriba);
  }
  function cabecera() {
    doc.setFillColor(verde); doc.rect(0, 0, 297, 25, 'F');
    texto('KAABMAP / ADMINISTRACIÓN GENERAL', margen, 9, 8, '#D7E9D0');
    texto('Auditoría de la plataforma', margen, 19, 16, '#FFFFFF'); y = 34;
  }
  function parrafo(valor, size = 8) {
    doc.setFontSize(size);
    for (const linea of doc.splitTextToSize(valor, ancho)) {
      texto(linea, margen, y, size); y += 4.5;
    }
    y += 1.5;
  }
  function encabezados() {
    doc.setFillColor('#DFEDD8'); doc.rect(margen, y, ancho, 12, 'F');
    let x = margen;
    COLUMNAS_AUDITORIA.forEach((titulo, i) => {
      doc.setFontSize(8); texto(doc.splitTextToSize(titulo, anchos[i] - 4), x + 2, y + 4.5);
      x += anchos[i];
    });
    y += 12;
  }
  function nueva() {
    doc.addPage(); cabecera();
    parrafo('Período: ' + criterios[0][1] + ' · Continuación', 7.5); encabezados();
  }
  cabecera();
  for (const [titulo, valor] of criterios) parrafo(titulo + ': ' + valor, 8);
  parrafo(NOTA_DETALLE_AUDITORIA, 7.5); y += 2;
  encabezados();
  if (!reporte.eventos.length) { y += 8; parrafo('No hay eventos con los filtros seleccionados.'); }
  for (let indice = 0; indice < reporte.eventos.length; indice += 1) {
    if (indice % 100 === 0) {
      await new Promise(resolve => setTimeout(resolve, 0)); cancelarLectura(signal);
    }
    doc.setFontSize(8);
    const celdas = filaAuditoria(reporte.eventos[indice]).map((valor, i) => doc.splitTextToSize(valor, anchos[i] - 4));
    const lineas = Math.max(...celdas.map(celda => celda.length));
    const altoFila = Math.max(14, lineas * 4 + 6);
    if (y + altoFila > limite) nueva();
    let cursor = 0;
    while (cursor < lineas) {
      if (y + 10 > limite) nueva();
      const cantidad = Math.min(lineas - cursor, Math.max(1, Math.floor((limite - y - 6) / 4)));
      const alto = Math.max(14, cantidad * 4 + 6);
      doc.setFillColor(indice % 2 ? '#F0F6ED' : '#FFFFFF'); doc.rect(margen, y, ancho, alto, 'F');
      let x = margen;
      celdas.forEach((celda, i) => {
        const segmento = celda.slice(cursor, cursor + cantidad);
        if (segmento.length) texto(segmento, x + 2, y + 5);
        x += anchos[i];
      });
      doc.setDrawColor('#D8E5D1'); doc.line(margen, y + alto, margen + ancho, y + alto);
      y += alto; cursor += cantidad;
    }
  }
  const paginas = doc.getNumberOfPages();
  for (let pagina = 1; pagina <= paginas; pagina += 1) {
    cancelarLectura(signal); doc.setPage(pagina);
    texto('KaabMap · Administración general · Horario de Ciudad de México', margen, 202, 7, '#657D68');
    doc.setFontSize(7); doc.text(pagina + ' / ' + paginas, 283, 202, { align: 'right' });
  }
  return doc.output('blob');
}
