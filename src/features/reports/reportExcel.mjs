import { coloresReporte as c } from './reportTheme.mjs';

export function celdaExcel(valor, estilo = {}) {
  const numerica = typeof valor === 'number';
  return { value: valor ?? 'Sin dato', type: numerica ? Number : String, fontSize: 11,
    textColor: c.tinta, align: numerica ? 'right' : 'left', wrap: true, alignVertical: 'top', ...estilo };
}

export function filaCombinada(valor, columnas, estilo = {}) {
  return [celdaExcel(valor, { columnSpan: columnas, ...estilo }), ...Array(columnas - 1).fill(null)];
}

export function tituloExcel(titulo, columnas) {
  return filaCombinada(titulo, columnas, { backgroundColor: c.bosque, textColor: c.blanco, fontWeight: 'bold',
    fontSize: 15, height: 32, alignVertical: 'center' });
}

function lineasExcel(valor, ancho) {
  return String(valor ?? 'Sin dato').split('\n').reduce((total, linea) => {
    // Una mayúscula o un símbolo ancho necesita más espacio que una cifra.
    const unidades = [...linea].reduce((suma, letra) => suma + (/[MWÁÉÍÓÚÑ@]/.test(letra) ? 1.35 : 1), 0);
    return total + Math.max(1, Math.ceil(unidades / Math.max(1, ancho - 3)));
  }, 0);
}

export function tablaExcel(titulos, filas, anchos, { numeroFormato } = {}) {
  const altura = fila => Math.min(409, Math.max(24, 9 + 15 * Math.max(...fila.map((valor, i) => lineasExcel(valor, anchos[i])))));
  const cabecera = titulos.map(valor => celdaExcel(valor, { height: altura(titulos) + 4,
    backgroundColor: c.suave, textColor: c.bosque, fontWeight: 'bold', alignVertical: 'center',
    bottomBorderStyle: 'thin', bottomBorderColor: c.borde }));
  return [cabecera, ...filas.map((fila, i) => {
    const height = altura(fila);
    return fila.map(valor => celdaExcel(valor, { height, backgroundColor: i % 2 ? c.crema : c.blanco,
      ...(typeof valor === 'number' && numeroFormato ? { format: numeroFormato } : {}) }));
  })];
}

export function hojaGraficasExcel(imagenes, prefijo = '') {
  const columnas = 10, data = [tituloExcel(prefijo + 'KaabMap · Gráficas de la consulta', columnas), []], images = [];
  for (const imagen of imagenes) {
    data.push(filaCombinada(imagen.titulo, columnas, { height: 27, fontWeight: 'bold', textColor: c.bosque, backgroundColor: c.suave }));
    const row = data.length + 1;
    // 591 px a 96 ppp ocupan 443.25 pt. Reservar 26 × 18 pt antes de la siguiente gráfica.
    for (let i = 0; i < 26; i += 1) data.push([celdaExcel('', { height: 18 })]);
    images.push({ content: imagen.blob, contentType: 'image/png', width: 1000, height: 591, dpi: 96,
      anchor: { row, column: 1 }, title: imagen.titulo, description: imagen.nota });
    data.push([]);
  }
  return { sheet: 'Gráficas', showGridLines: false, columns: Array(columnas).fill({ width: 16 }), data, images };
}
