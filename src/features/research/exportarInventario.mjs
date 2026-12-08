import { fechaMexico, fechaVisible, instanteVisible, nombreArchivoReporte, numero, sumarMedida, textoEstado } from './inventarioModel.mjs';
import { crearImagenesGraficas } from './renderGraficas.mjs';
import { celdaExcel, filaCombinada, hojaGraficasExcel, tablaExcel, tituloExcel } from '../reports/reportExcel.mjs';
import { crearDisenoPdf } from '../reports/reportPdf.mjs';
import { coloresReporte as c } from '../reports/reportTheme.mjs';
import { singularPlural } from '../reports/concordancia.mjs';

const areaReporte = reporte => reporte.rol === 1 ? 'ADMINISTRACIÓN' : 'INVESTIGACIÓN';

const detalleEspecies = registro => registro.inventario.length
  ? registro.inventario.map(fila => `${fila.nombreComun} · ${fila.nombreCientifico}\n${numero(fila.cajas)} cajas · ${numero(fila.jobones)} jobones`).join('\n\n')
  : 'Sin inventario registrado';
const encabezados = ['Meliponario', 'Zona', 'Municipio', 'Localidad', 'Especies y conteos', 'Cajas registradas', 'Jobones registrados', 'Última ficha aprobada', 'Estado operativo', 'Visibilidad'];
export const territorioReporte = registro => [registro.localidad, registro.municipio].join(', ');

// Una fila por meliponario. Las especies se agrupan sin perder sus conteos.
export function filasReporte(reporte) {
  return reporte.registros.map(r => [r.nombre, r.zonas.map(z => z.nombre).join(' / ') || 'Sin zona', r.municipio, r.localidad,
    detalleEspecies(r), sumarMedida([r], 'cajas').total, sumarMedida([r], 'jobones').total,
    fechaVisible(r.fechaFicha), textoEstado(r.estadoOperativo), textoEstado(r.visibilidad)]);
}

function indicadoresInventario(r) {
  return [['Meliponarios', r.meliponarios], ['Especies', r.especies], ['Localidades', r.localidades],
    ['Cajas registradas', r.cajas.total], ['Jobones registrados', r.jobones.total]];
}

export function prepararHojasExcel(reporte, imagenes = []) {
  const r = reporte.resumen;
  const ejemplo = reporte.modo === 'ejemplo' ? 'EJEMPLO · ' : '';
  const anchos = [33, 27, 21, 24, 67, 20, 20, 26, 24, 20];
  const criterios = [
    ['Fuente', reporte.fuente], ['Generado', instanteVisible(reporte.generado)],
    ...reporte.criterios, ['Alcance', reporte.alcance], ['Consulta de datos', instanteVisible(reporte.fechaConsulta)],
    ['Gráficas', reporte.incluirGraficas ? 'Incluidas con los tipos elegidos en el panel' : 'No incluidas'],
  ];
  const hojas = [
    { sheet: 'Resumen', showGridLines: false, columns: Array(10).fill({ width: 16 }), data: [
      tituloExcel(ejemplo + 'KaabMap · ' + areaReporte(reporte), 10),
      filaCombinada(reporte.titulo, 10, { fontSize: 19, fontWeight: 'bold', textColor: c.bosque, height: 36 }), [],
      indicadoresInventario(r).flatMap(([nombre]) => [celdaExcel(nombre,
        { columnSpan: 2, backgroundColor: c.suave, textColor: c.bosque, height: 25 }), null]),
      indicadoresInventario(r).flatMap(([, total]) => [celdaExcel(total,
        { columnSpan: 2, backgroundColor: c.crema, fontSize: 21, fontWeight: 'bold', height: 34, align: 'left' }), null]), [],
      filaCombinada('Lectura del inventario', 10, { fontSize: 14, fontWeight: 'bold', height: 27 }),
      filaCombinada(`Filas de especie sin conteo: ${r.cajas.faltantes} en cajas y ${r.jobones.faltantes} en jobones. Los valores registrados en cero se conservan.`, 10, { height: 34 }),
      filaCombinada(reporte.nota, 10, { height: 50 }),
      filaCombinada('Inventario: una fila por meliponario, con todas sus especies. Consulta: filtros y alcance. Gráficas: visualizaciones elegidas en el panel, cuando se incluyan.', 10, { height: 38 }),
    ] },
    { sheet: 'Inventario', showGridLines: false, orientation: 'landscape', stickyRowsCount: 2,
      columns: anchos.map(width => ({ width })), data: [
        tituloExcel(ejemplo + 'Inventario · Una fila por meliponario', 10),
        ...tablaExcel(encabezados, filasReporte(reporte), anchos, { numeroFormato: '#,##0' }), [],
        filaCombinada(`TOTAL DEL ALCANCE · ${r.meliponarios} ${singularPlural(r.meliponarios, 'meliponario')} · ${numero(r.cajas.total)} cajas registradas · ${numero(r.jobones.total)} jobones registrados`,
          10, { fontWeight: 'bold', backgroundColor: c.suave, height: 32 }),
      ],
    },
    { sheet: 'Consulta', showGridLines: false, columns: [{ width: 30 }, { width: 100 }], data: [
      tituloExcel(ejemplo + 'Filtros y alcance del reporte', 2),
      ...tablaExcel(['Criterio', 'Valor'], criterios, [30, 100]), [],
      filaCombinada('Estos criterios describen cómo se obtuvo el reporte; no son conclusiones del estudio.', 2, { height: 30 }),
    ] },
  ];
  if (imagenes.length) hojas.splice(2, 0, hojaGraficasExcel(imagenes, ejemplo));
  return hojas;
}

export async function crearExcel(reporte, imagenes) {
  const [{ default: writeExcelFile }, figuras] = await Promise.all([
    import('write-excel-file/universal'), imagenes ? Promise.resolve(imagenes) : crearImagenesGraficas(reporte),
  ]);
  return writeExcelFile(prepararHojasExcel(reporte, figuras)).toBlob();
}

export async function crearPDF(reporte, fuenteBase64, imagenes) {
  const [pdf, figuras] = await Promise.all([
    crearDisenoPdf({ titulo: reporte.titulo, area: areaReporte(reporte), asunto: reporte.fuente,
      sello: reporte.modo === 'ejemplo' ? 'EJEMPLO · DATOS FICTICIOS' : 'CONSULTA AUTORIZADA',
      pie: 'KaabMap · Inventario territorial · ' + fechaMexico(reporte.generado), fuenteBase64 }),
    imagenes ? Promise.resolve(imagenes) : crearImagenesGraficas(reporte),
  ]);
  pdf.parrafo('Generado: ' + instanteVisible(reporte.generado) + '  |  Consulta de datos: ' + instanteVisible(reporte.fechaConsulta));
  pdf.parrafo(reporte.alcance + ' · ' + reporte.registros.length + ' ' + singularPlural(reporte.registros.length, 'meliponario'));
  const r = reporte.resumen;
  pdf.indicadores(indicadoresInventario(r).map(([nombre, valor]) => [nombre, numero(valor)]), 5);
  pdf.subtitulo('Filtros aplicados');
  pdf.parrafo(reporte.criterios.map(([nombre, valor]) => nombre + ': ' + valor).join('  ·  '));
  const filas = reporte.registros.map(registro => {
    const datoTotal = medida => {
      const dato = sumarMedida([registro], medida);
      return numero(dato.total) + (dato.total !== null && dato.faltantes ? '*' : '');
    };
    return [registro.nombre, territorioReporte(registro), detalleEspecies(registro), datoTotal('cajas'), datoTotal('jobones'),
      fechaVisible(registro.fechaFicha), textoEstado(registro.estadoOperativo) + '\n' + textoEstado(registro.visibilidad)];
  });
  await pdf.tabla(['Meliponario', 'Localidad / municipio', 'Especies y conteos', 'Cajas', 'Jobones', 'Última ficha', 'Estado'],
    [43, 44, 85, 19, 20, 28, 30], filas, {
      nombre: 'Inventario por meliponario', numericas: [3, 4], vacio: 'No hay meliponarios en el alcance seleccionado.',
      nota: 'Una fila por meliponario. Las especies incluyen sus conteos; los totales suman solo los datos registrados. * indica un total parcial por datos faltantes.',
    });
  pdf.parrafo(`TOTAL · ${r.meliponarios} ${singularPlural(r.meliponarios, 'meliponario')} · ${r.especies} ${singularPlural(r.especies, 'especie')} · ${numero(r.cajas.total)} cajas registradas · ${numero(r.jobones.total)} jobones registrados`, { size: 10, tono: c.bosque });
  pdf.parrafo(`Datos faltantes: ${r.cajas.faltantes} filas de especie en cajas; ${r.jobones.faltantes} en jobones. No se convierten cajas o jobones en abejas individuales.`);
  pdf.graficas(figuras, 'Gráficas de la consulta');
  return pdf.finalizar();
}

export function descargarArchivo(blob, nombre) {
  const url = URL.createObjectURL(blob), enlace = document.createElement('a');
  enlace.href = url; enlace.download = nombre; document.body.append(enlace); enlace.click(); enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export async function exportarReporte(reporte, formato, autorizar) {
  if (!['xlsx', 'pdf'].includes(formato) || typeof autorizar !== 'function') throw new Error('No se pudo validar la descarga del reporte.');
  await autorizar();
  const imagenes = await crearImagenesGraficas(reporte);
  const blob = formato === 'xlsx' ? await crearExcel(reporte, imagenes) : await crearPDF(reporte, undefined, imagenes);
  await autorizar();
  descargarArchivo(blob, nombreArchivoReporte(reporte, formato));
}
