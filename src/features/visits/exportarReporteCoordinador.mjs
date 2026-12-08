import { instanteVisible } from './fechasVisita.mjs';
import { columnasReporteVisitas, etiquetaVisita, graficasVisitas, indicadoresVisitas, nombreConsultaVisitas, valoresVisitaReporte } from './reporteCoordinadorModel.mjs';
import { graficasTecnicas, tablasActividad } from './reporteActividadModel.mjs';
import { separarGraficasParaExportar } from '../research/researchCharts.mjs';
import { crearImagenesDeGraficas } from '../research/renderGraficas.mjs';
import { filaCombinada, hojaGraficasExcel, tablaExcel, tituloExcel } from '../reports/reportExcel.mjs';
import { crearDisenoPdf } from '../reports/reportPdf.mjs';
import { coloresReporte as c } from '../reports/reportTheme.mjs';
import { singularPlural } from '../reports/concordancia.mjs';

const fuenteReporte = reporte => nombreConsultaVisitas(reporte.fuente);
const areaReporte = reporte => reporte.rol === 4 ? 'TRABAJO DE CAMPO' : 'COORDINACIÓN DE CAMPO';

export function nombreReporteCoordinador(reporte, extension) {
  const partes = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(reporte.generado)).map(parte => [parte.type, parte.value]));
  const sello = ['year', 'month', 'day', 'hour', 'minute', 'second'].map(clave => partes[clave]).join('');
  return `KaabMap_visitas_${reporte.rol === 4 ? 'trabajador' : 'coordinador'}_${reporte.fuente}_${reporte.alcance}_${reporte.filas.length}_${sello}.${extension}`;
}

const totalVisitas = reporte => `TOTAL DEL ALCANCE · ${reporte.filas.length} ${singularPlural(reporte.filas.length, 'visita')} · ${reporte.resumen.meliponarios} ${singularPlural(reporte.resumen.meliponarios, 'meliponario')}`;
const notaFichas = 'Los indicadores de fichas representan su estado actual. No equivalen a visitas realizadas ni a aprobaciones ocurridas dentro del período.';
const hojasActividad = {
  'Contexto actual de la cuenta': 'Contexto actual', 'Equipos actuales': 'Equipos',
  'Agenda territorial actual': 'Agenda territorial', 'Cobertura del detalle técnico': 'Detalle disponible',
  'Especies observadas en las fichas': 'Especies observadas', 'Prácticas de manejo registradas': 'Manejo técnico',
};

export function prepararExcelCoordinador(reporte, imagenes = []) {
  const columnas = columnasReporteVisitas(reporte.fuente, reporte.rol), n = columnas.length;
  const anchos = columnas.map(columna => columna.ancho);
  const filas = reporte.filas.map(fila => valoresVisitaReporte(fila, reporte.fuente, reporte.rol));
  const criterios = [...reporte.criterios, ['Generado', instanteVisible(reporte.generado)],
    ['Consulta finalizada', instanteVisible(reporte.fechaConsulta)]];
  const hojas = [
    { sheet: 'Resumen', showGridLines: false, columns: [{ width: 42 }, { width: 72 }], data: [
      tituloExcel('KaabMap · ' + areaReporte(reporte), 2),
      filaCombinada(reporte.titulo, 2, { fontSize: 19, fontWeight: 'bold', textColor: c.bosque, height: 36 }), [],
      ...tablaExcel(['Indicador', 'Total'], indicadoresVisitas(reporte.resumen), [42, 72]), [],
      filaCombinada(reporte.nota, 2, { height: 57 }), filaCombinada(notaFichas, 2, { height: 43 }),
    ] },
    { sheet: 'Visitas', showGridLines: false, orientation: 'landscape', stickyRowsCount: 2,
      columns: anchos.map(width => ({ width })), data: [
        tituloExcel('Visitas · Detalle del alcance', n),
        ...tablaExcel(columnas.map(columna => columna.titulo), filas, anchos), [],
        filaCombinada(totalVisitas(reporte), n, { fontWeight: 'bold', backgroundColor: c.suave, height: 27 }),
      ],
    },
    { sheet: 'Consulta', showGridLines: false, columns: [{ width: 30 }, { width: 96 }], data: [
      tituloExcel('Filtros y alcance del reporte', 2),
      ...tablaExcel(['Criterio', 'Valor'], criterios, [30, 96]), [],
      filaCombinada(reporte.rol === 4
        ? 'Consulta propia del trabajador. Las asignaciones vigentes y el calendario son fuentes distintas; no se presentan como visitas realizadas.'
        : 'Los nombres de trabajador pueden corresponder a personas distintas con el mismo nombre. No se calcula un total de trabajadores únicos.',
      2, { height: 43 }),
    ] },
  ];
  if (imagenes.length) hojas.splice(2, 0, hojaGraficasExcel(imagenes));
  for (const [i, tabla] of tablasActividad(reporte, etiquetaVisita).entries()) {
    const anchosDetalle = tabla.anchos.map(ancho => Math.max(20, Math.round(ancho / 2)));
    const total = tabla.encabezados.length;
    hojas.push({ sheet: hojasActividad[tabla.titulo] || 'Detalle ' + i, showGridLines: false, stickyRowsCount: 3,
      columns: anchosDetalle.map(width => ({ width })), data: [
        tituloExcel(tabla.titulo, total),
        filaCombinada(tabla.nota || 'Datos consultables del alcance indicado.', total, { height: 47 }),
        ...tablaExcel(tabla.encabezados, tabla.filas, anchosDetalle),
      ] });
  }
  return hojas;
}

export async function crearExcelCoordinador(reporte, imagenes = []) {
  const { default: escribir } = await import('write-excel-file/universal');
  return escribir(prepararExcelCoordinador(reporte, imagenes)).toBlob();
}

export async function crearPdfCoordinador(reporte, imagenes = [], fuenteBase64) {
  const pdf = await crearDisenoPdf({ titulo: reporte.titulo, area: areaReporte(reporte), asunto: fuenteReporte(reporte),
    pie: 'KaabMap · ' + areaReporte(reporte) + ' · Estados de la consulta indicada', fuenteBase64 });
  pdf.parrafo('Generado: ' + instanteVisible(reporte.generado) + '  |  Consulta: ' + instanteVisible(reporte.fechaConsulta));
  pdf.indicadores(indicadoresVisitas(reporte.resumen));
  pdf.subtitulo('Filtros y alcance');
  pdf.parrafo(reporte.criterios.map(([nombre, valor]) => nombre + ': ' + valor).join(' · '));
  const columnas = columnasReporteVisitas(reporte.fuente, reporte.rol);
  await pdf.tabla(columnas.map(columna => columna.titulo), columnas.map(columna => columna.ancho),
    reporte.filas.map(fila => valoresVisitaReporte(fila, reporte.fuente, reporte.rol)),
    { nombre: 'Visitas consultadas', nota: reporte.nota, size: 7.7, vacio: 'No hay visitas en el alcance seleccionado.' });
  pdf.parrafo(totalVisitas(reporte), { size: 10, tono: c.bosque });
  for (const tabla of tablasActividad(reporte, etiquetaVisita)) {
    await pdf.tabla(tabla.encabezados, tabla.anchos, tabla.filas, { nombre: tabla.titulo, nota: tabla.nota });
  }
  pdf.graficas(imagenes, 'Gráficas de las visitas consultadas');
  return pdf.finalizar();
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
