import { instanteVisible } from './fechasVisita.mjs';
import { columnasReporteVisitas, etiquetaVisita, graficasVisitas, indicadoresVisitas, nombreConsultaVisitas, valoresVisitaReporte } from './reporteCoordinadorModel.mjs';
import { graficasTecnicas, tablasActividad } from './reporteActividadModel.mjs';
import { separarGraficasParaExportar } from '../research/researchCharts.mjs';
import { crearImagenesDeGraficas } from '../research/renderGraficas.mjs';

const verde = '#145B42';
const celda = (valor, estilo = {}) => ({ value: valor ?? 'Sin dato', type: typeof valor === 'number' ? Number : String, wrap: true, verticalAlignment: 'top', ...estilo });
const combinada = (valor, columnas, estilo = {}) => [celda(valor, { columnSpan: columnas, height: 28, ...estilo }), ...Array(columnas - 1).fill(null)];
const fuenteReporte = reporte => nombreConsultaVisitas(reporte.fuente);
const areaReporte = reporte => reporte.rol === 4 ? 'TRABAJO DE CAMPO' : 'COORDINACIÓN DE CAMPO';

export function nombreReporteCoordinador(reporte, extension) {
  const partes = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(reporte.generado)).map(parte => [parte.type, parte.value]));
  const sello = ['year', 'month', 'day', 'hour', 'minute', 'second'].map(clave => partes[clave]).join('');
  return `KaabMap_visitas_${reporte.rol === 4 ? 'trabajador' : 'coordinador'}_${reporte.fuente}_${reporte.alcance}_${reporte.filas.length}_${sello}.${extension}`;
}
export function prepararExcelCoordinador(reporte, imagenes = []) {
  const columnas = columnasReporteVisitas(reporte.fuente, reporte.rol), n = columnas.length;
  const inicio = [
    combinada('KAABMAP · ' + areaReporte(reporte), n, { fontSize: 12, fontWeight: 'bold', backgroundColor: verde, textColor: '#FFFFFF', height: 27 }),
    combinada(reporte.titulo, n, { fontSize: 22, fontWeight: 'bold', textColor: verde, height: 40 }),
    combinada(fuenteReporte(reporte), n, { fontSize: 12, textColor: '#52705A' }),
    combinada(`${reporte.filas.length} visitas · ${reporte.alcance === 'seleccionados' ? 'Solo seleccionadas' : 'Todos los resultados filtrados'} · ${instanteVisible(reporte.generado)} · CDMX`, n),
  ];
  const indicadores = indicadoresVisitas(reporte.resumen);
  const hojas = [
    { sheet: 'Resumen', showGridLines: false, columns: Array(n).fill({ width: 20 }), data: [
      ...inicio, [], ...indicadores.map(([nombre, total]) => [celda(nombre, { columnSpan: 3, backgroundColor: '#E7F0E2', height: 33, fontWeight: 'bold' }), null, null, celda(total, { fontSize: 20, fontWeight: 'bold', textColor: verde, height: 33 })]),
      [], combinada(reporte.nota, n, { height: 54 }), combinada('Los indicadores de fichas representan su estado actual. No equivalen a visitas realizadas ni a aprobaciones ocurridas dentro del período.', n, { height: 42 }),
    ] },
    { sheet: 'Visitas', showGridLines: false, orientation: 'landscape', stickyRowsCount: 6, columns: columnas.map(columna => ({ width: columna.ancho })), data: [
      ...inicio, [], columnas.map(columna => celda(columna.titulo, { height: 30, backgroundColor: verde, textColor: '#FFFFFF', fontWeight: 'bold' })),
      ...reporte.filas.map((fila, indice) => valoresVisitaReporte(fila, reporte.fuente, reporte.rol).map(valor => celda(valor, { height: 46, backgroundColor: indice % 2 ? '#EFF5EC' : '#FFFFFF' }))),
      [], combinada(`TOTAL DEL ALCANCE · ${reporte.filas.length} visitas · ${reporte.resumen.meliponarios} meliponarios`, n, { fontWeight: 'bold', backgroundColor: '#DEEDD7' }),
    ] },
    { sheet: 'Consulta', showGridLines: false, columns: Array(n).fill({ width: 20 }), data: [
      ...inicio, [], combinada('Filtros y alcance del reporte', n, { height: 34, fontWeight: 'bold', fontSize: 16, textColor: verde }),
      ...[...reporte.criterios, ['Consulta finalizada', instanteVisible(reporte.fechaConsulta) + ' · CDMX']].map(([nombre, valor]) => [celda(nombre, { columnSpan: 2, fontWeight: 'bold', backgroundColor: '#EAF2E5', height: 30 }), null,
        celda(valor, { columnSpan: n - 2, backgroundColor: '#F5F8F2', height: 30 }), ...Array(n - 3).fill(null)]),
      [], combinada(reporte.rol === 4 ? 'Consulta propia del trabajador. Las asignaciones vigentes y el calendario son fuentes distintas; no se presentan como visitas realizadas.' : 'Los nombres de trabajador pueden corresponder a personas distintas con el mismo nombre. No se calcula un total de trabajadores únicos.', n, { height: 43 }),
    ] },
  ];
  if (imagenes.length) {
    const data = [...inicio, []], images = [];
    imagenes.forEach(imagen => {
      data.push(combinada(imagen.titulo, n, { height: 30, fontWeight: 'bold', textColor: verde }));
      const fila = data.length + 1;
      for (let i = 0; i < 26; i += 1) data.push([celda('', { height: 18 })]);
      images.push({ content: imagen.blob, contentType: 'image/png', width: 1000, height: 591, dpi: 96, anchor: { row: fila, column: 1 }, title: imagen.titulo, description: imagen.nota });
      data.push([]);
    });
    hojas.splice(2, 0, { sheet: 'Gráficas', showGridLines: false, columns: Array(n).fill({ width: 20 }), data, images });
  }
  for (const [i, tabla] of tablasActividad(reporte, etiquetaVisita).entries()) {
    const titulos = tabla.encabezados;
    const nombres = { 'Contexto actual de la cuenta': 'Contexto actual', 'Equipos actuales': 'Equipos', 'Agenda territorial actual': 'Agenda territorial', 'Cobertura del detalle técnico': 'Detalle disponible', 'Especies observadas en las fichas': 'Especies observadas', 'Prácticas de manejo registradas': 'Manejo técnico' };
    hojas.push({ sheet: nombres[tabla.titulo] || 'Detalle ' + i, showGridLines: false,
      columns: titulos.map((_, j) => ({ width: Math.max(20, tabla.anchos[j] / 2) })), data: [
        combinada(tabla.titulo, titulos.length, { fontWeight: 'bold', fontSize: 16, textColor: verde, height: 35 }),
        combinada(tabla.nota || 'Datos consultables del alcance indicado.', titulos.length, { height: 55 }), [],
        titulos.map(t => celda(t, { backgroundColor: verde, textColor: '#FFFFFF', fontWeight: 'bold', height: 30 })),
        ...tabla.filas.map((fila, j) => fila.map(v => celda(v, { height: 58, backgroundColor: j % 2 ? '#EFF5EC' : '#FFFFFF' }))),
      ] });
  }
  return hojas;
}
export async function crearExcelCoordinador(reporte, imagenes = []) {
  const { default: escribir } = await import('write-excel-file/universal');
  return escribir(prepararExcelCoordinador(reporte, imagenes)).toBlob();
}
async function cargarFuente() {
  const respuesta = await fetch(new URL('../research/assets/DejaVuSans.ttf', import.meta.url));
  if (!respuesta.ok) throw new Error('No se pudo cargar la tipografía del reporte. Vuelve a intentar.');
  const bytes = new Uint8Array(await respuesta.arrayBuffer());
  let texto = '';
  for (let i = 0; i < bytes.length; i += 8192) texto += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(texto);
}
export async function crearPdfCoordinador(reporte, imagenes = [], fuenteBase64) {
  const [{ jsPDF }, fuente] = await Promise.all([import('jspdf'), fuenteBase64 ? Promise.resolve(fuenteBase64) : cargarFuente()]);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true, putOnlyUsedFonts: true });
  doc.addFileToVFS('KaabMap.ttf', fuente); doc.addFont('KaabMap.ttf', 'KaabMap', 'normal'); doc.setFont('KaabMap');
  doc.setProperties({ title: reporte.titulo, subject: fuenteReporte(reporte), author: 'KaabMap' });
  let y = 34;
  const margen = 14, ancho = 269, limite = 191;
  function texto(valor, x, arriba, size = 8, color = '#264E3B') { doc.setFontSize(size); doc.setTextColor(color); doc.text(Array.isArray(valor) ? valor : String(valor), x, arriba); }
  function cabecera(titulo = reporte.titulo) {
    doc.setFillColor(verde); doc.rect(0, 0, 297, 25, 'F');
    texto('KAABMAP / ' + areaReporte(reporte), margen, 9, 8, '#D7E9D0'); texto(titulo, margen, 19, 16, '#FFFFFF'); y = 34;
  }
  function nueva(titulo) { doc.addPage(); cabecera(titulo || reporte.titulo + ' · continuación'); }
  function parrafo(valor, size = 8) {
    doc.setFontSize(size);
    doc.splitTextToSize(String(valor), ancho).forEach(linea => { if (y + 5 > limite) nueva(); texto(linea, margen, y, size); y += 4.7; }); y += 2;
  }
  cabecera();
  parrafo(fuenteReporte(reporte) + ' · ' + (reporte.alcance === 'seleccionados' ? 'Solo visitas seleccionadas' : 'Todos los resultados filtrados'));
  parrafo('Generado: ' + instanteVisible(reporte.generado) + ' · CDMX  |  Consulta: ' + instanteVisible(reporte.fechaConsulta));
  const indicadores = indicadoresVisitas(reporte.resumen);
  indicadores.forEach(([nombre, total], i) => {
    const x = margen + i % 4 * 68, arriba = y + Math.floor(i / 4) * 26; doc.setFillColor('#EDF4E8'); doc.roundedRect(x, arriba, 64, 22, 2, 2, 'F');
    texto(nombre.toUpperCase(), x + 3, arriba + 6, 7, '#58775B'); texto(total ?? 'Sin dato', x + 3, arriba + 17, 18, verde);
  }); y += Math.ceil(indicadores.length / 4) * 26 + 3;
  parrafo(reporte.criterios.map(([nombre, valor]) => nombre + ': ' + valor).join(' · '), 7.5);
  parrafo(reporte.nota, 7.5);
  const columnas = columnasReporteVisitas(reporte.fuente, reporte.rol);
  const suma = columnas.reduce((total, columna) => total + columna.ancho, 0);
  const anchos = columnas.map(columna => columna.ancho / suma * ancho);
  function encabezados() {
    if (y + 14 > limite) nueva();
    doc.setFillColor('#DFEDD8'); doc.rect(margen, y - 4, ancho, 12, 'F');
    let x = margen;
    columnas.forEach((columna, i) => { doc.setFontSize(7); const lineas = doc.splitTextToSize(columna.titulo, anchos[i] - 4); texto(lineas, x + 2, y, 7); x += anchos[i]; });
    y += 15;
  }
  encabezados();
  reporte.filas.forEach((fila, indice) => {
    doc.setFontSize(7.5);
    const celdas = valoresVisitaReporte(fila, reporte.fuente, reporte.rol).map((valor, i) => doc.splitTextToSize(String(valor), anchos[i] - 4));
    const lineas = Math.max(...celdas.map(celda => celda.length));
    if (y + lineas * 4 + 5 > limite && lineas * 4 + 5 < 140) { nueva(); encabezados(); }
    let cursor = 0;
    while (cursor < lineas) {
      if (y + 9 > limite) { nueva(); encabezados(); }
      const cantidad = Math.min(lineas - cursor, Math.max(1, Math.floor((limite - y - 5) / 4))), alto = cantidad * 4 + 5;
      doc.setFillColor(indice % 2 ? '#F0F6ED' : '#FFFFFF'); doc.rect(margen, y - 3, ancho, alto, 'F');
      let x = margen;
      celdas.forEach((celda, i) => { const segmento = celda.slice(cursor, cursor + cantidad); if (segmento.length) { doc.setFontSize(7.5); doc.setTextColor('#264E3B'); doc.text(segmento, x + 2, y + 1, { lineHeightFactor: 1.4 }); } x += anchos[i]; });
      y += alto; cursor += cantidad;
    }
  });
  y += 5; parrafo(`TOTAL DEL ALCANCE · ${reporte.filas.length} visitas · ${reporte.resumen.meliponarios} meliponarios`, 10);
  for (const tabla of tablasActividad(reporte, etiquetaVisita)) {
    // Continuar en el espacio disponible. Mantener título, nota, encabezado y
    // al menos una línea de datos juntos; repetir encabezado al cambiar de página.
    doc.setFontSize(8);
    const altoNota = tabla.nota ? doc.splitTextToSize(tabla.nota, ancho).length * 4.7 + 2 : 0;
    const titulosExtra = tabla.encabezados.map((t, i) => doc.splitTextToSize(t, tabla.anchos[i] - 4));
    const altoCabecera = Math.max(1, ...titulosExtra.map(t => t.length)) * 4 + 7;
    const primera = tabla.filas[0] || [];
    const altoPrimera = Math.max(1, ...primera.map((v, i) => doc.splitTextToSize(String(v ?? 'Sin dato'), tabla.anchos[i] - 4).length)) * 4 + 5;
    const altoInicio = 17 + altoNota + altoCabecera + (altoPrimera <= limite - 34 - altoNota - altoCabecera ? altoPrimera : 9);
    if (y + altoInicio > limite) nueva(tabla.titulo);
    else { y += 9; texto(tabla.titulo, margen, y, 12, verde); y += 8; }
    if (tabla.nota) parrafo(tabla.nota, 8);
    const cabeceraExtra = () => {
      doc.setFillColor('#DFEDD8'); doc.rect(margen, y - 4, ancho, altoCabecera - 2, 'F'); let x = margen;
      titulosExtra.forEach((t, i) => { texto(t, x + 2, y, 8); x += tabla.anchos[i]; }); y += altoCabecera;
    };
    cabeceraExtra();
    tabla.filas.forEach((fila, indice) => {
      doc.setFontSize(8); const celdas = fila.map((v, i) => doc.splitTextToSize(String(v ?? 'Sin dato'), tabla.anchos[i] - 4));
      const lineas = Math.max(...celdas.map(c => c.length)); let cursor = 0;
      const altoFila = lineas * 4 + 5;
      if (y + altoFila > limite && altoFila <= limite - 34 - altoCabecera) { nueva(tabla.titulo + ' · continuación'); cabeceraExtra(); }
      while (cursor < lineas) {
        if (y + 9 > limite) { nueva(tabla.titulo + ' · continuación'); cabeceraExtra(); }
        const cantidad = Math.min(lineas - cursor, Math.max(1, Math.floor((limite - y - 5) / 4))), alto = cantidad * 4 + 5;
        doc.setFillColor(indice % 2 ? '#F0F6ED' : '#FFFFFF'); doc.rect(margen, y - 3, ancho, alto, 'F'); let x = margen;
        celdas.forEach((c, i) => { const segmento = c.slice(cursor, cursor + cantidad); if (segmento.length) texto(segmento, x + 2, y + 1, 8); x += tabla.anchos[i]; });
        y += alto; cursor += cantidad;
      }
    });
    y += 4;
  }
  for (let inicio = 0; inicio < imagenes.length; inicio += 4) {
    nueva('Gráficas de las visitas consultadas');
    imagenes.slice(inicio, inicio + 4).forEach((imagen, i) => {
      const x = margen + i % 2 * 137, arriba = 31 + Math.floor(i / 2) * 83;
      doc.setDrawColor('#D8E5D1'); doc.roundedRect(x, arriba, 132, 79, 2, 2, 'S'); doc.addImage(imagen.dataURL, 'PNG', x + 2, arriba + 1, 128, 75.6);
    });
  }
  const paginas = doc.getNumberOfPages();
  for (let pagina = 1; pagina <= paginas; pagina += 1) {
    doc.setPage(pagina); texto('KaabMap · ' + areaReporte(reporte) + ' · Estados de la consulta indicada', margen, 202, 7, '#657D68');
    doc.setFontSize(7); doc.text(`${pagina} / ${paginas}`, 283, 202, { align: 'right' });
  }
  return doc.output('blob');
}
export async function exportarReporteCoordinador(reporte, formato, autorizar) {
  if (!['xlsx', 'pdf'].includes(formato) || typeof autorizar !== 'function') throw new Error('No se pudo validar la exportación.');
  await autorizar();
  const definiciones = [...graficasVisitas(reporte.resumen, reporte.graficas, reporte.rol, reporte.colores), ...(reporte.fichas?.length ? graficasTecnicas(reporte.fichas, reporte.graficas, reporte.paletasTecnicas) : [])];
  const figuras = reporte.incluirGraficas ? await crearImagenesDeGraficas(separarGraficasParaExportar(definiciones)) : [];
  const blob = formato === 'xlsx' ? await crearExcelCoordinador(reporte, figuras) : await crearPdfCoordinador(reporte, figuras);
  await autorizar();
  const url = URL.createObjectURL(blob), enlace = document.createElement('a');
  enlace.href = url; enlace.download = nombreReporteCoordinador(reporte, formato); document.body.append(enlace); enlace.click(); enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
