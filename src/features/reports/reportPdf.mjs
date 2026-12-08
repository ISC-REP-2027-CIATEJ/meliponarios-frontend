import { coloresReporte as c } from './reportTheme.mjs';
import { cancelarLectura } from './rpcPages.mjs';

async function cargarFuente(signal) {
  const respuesta = await fetch(new URL('../research/assets/DejaVuSans.ttf', import.meta.url), { signal });
  if (!respuesta.ok) throw new Error('No se pudo cargar la tipografía del reporte. Vuelve a intentar.');
  const bytes = new Uint8Array(await respuesta.arrayBuffer());
  let texto = '';
  for (let i = 0; i < bytes.length; i += 8192) texto += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(texto);
}

// El logo es opcional: si no se puede leer, el informe se genera sin él.
async function cargarLogo(signal) {
  try {
    const respuesta = await fetch(new URL('./assets/kaabmap-logo.png', import.meta.url), { signal });
    if (!respuesta.ok) return null;
    const bytes = new Uint8Array(await respuesta.arrayBuffer());
    let texto = '';
    for (let i = 0; i < bytes.length; i += 8192) texto += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return 'data:image/png;base64,' + btoa(texto);
  } catch (error) {
    if (signal?.aborted) throw error;
    return null;
  }
}

export async function crearDisenoPdf({ titulo, area, asunto, sello, pie, fuenteBase64, logo, signal }) {
  cancelarLectura(signal);
  const [{ jsPDF }, fuente, imagenLogo] = await Promise.all([import('jspdf'), fuenteBase64 || cargarFuente(signal),
    logo === undefined ? cargarLogo(signal) : logo]);
  cancelarLectura(signal);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true, putOnlyUsedFonts: true });
  doc.addFileToVFS('KaabMap.ttf', fuente);
  doc.addFont('KaabMap.ttf', 'KaabMap', 'normal');
  doc.setFont('KaabMap');
  doc.setProperties({ title: titulo, subject: asunto, author: 'KaabMap' });

  const margen = 14, limite = 193;
  const ancho = doc.internal.pageSize.getWidth() - 2 * margen;
  let y, inicioPagina;

  function texto(valor, x, arriba, size, color = c.tinta, align = 'left') {
    doc.setFontSize(size);
    doc.setTextColor(color);
    doc.text(String(valor), x, arriba, { align });
  }
  function dividir(valor, width, size) {
    doc.setFontSize(size);
    return doc.splitTextToSize(String(valor ?? 'Sin dato'), width);
  }
  function cabecera(seccion) {
    const sangria = imagenLogo ? 24 : 0;
    const lineas = dividir(titulo, ancho - sangria - (sello ? 63 : 0), 17);
    const alto = 22 + lineas.length * 7;
    doc.setFillColor(c.bosque); doc.rect(0, 0, ancho + 2 * margen, alto, 'F');
    if (imagenLogo) {
      // Insignia blanca para que el contorno verde del logo contraste con la cabecera.
      const lado = 19, arriba = Math.max(4, (alto - lado) / 2);
      doc.setFillColor(c.blanco); doc.roundedRect(margen, arriba, lado, lado, 4, 4, 'F');
      doc.addImage(imagenLogo, 'PNG', margen + 1.5, arriba + 1.5, lado - 3, lado - 3, 'kaabmap-logo', 'FAST');
    }
    texto('KaabMap  /  ' + area, margen + sangria, 11, 9, c.suave);
    lineas.forEach((linea, i) => texto(linea, margen + sangria, 21 + i * 7, 17, c.blanco));
    if (sello) texto(sello, margen + ancho, 11, 8, c.suave, 'right');
    y = alto + 7;
    if (seccion) {
      texto(seccion, margen, y + 3, 10, c.bosque);
      y += 10;
    }
    inicioPagina = y;
  }
  function nueva(seccion = 'Continuación') {
    cancelarLectura(signal);
    doc.addPage();
    cabecera(seccion);
  }
  function parrafo(valor, { size = 8.5, tono = c.tinta } = {}) {
    for (const linea of dividir(valor, ancho, size)) {
      if (y + 5 > limite) nueva();
      texto(linea, margen, y + 3.5, size, tono);
      y += 4.5;
    }
    y += 2;
  }
  function subtitulo(valor, reservar = 11) {
    if (y + 9 + reservar > limite) nueva();
    y += 2;
    texto(valor, margen, y + 4, 11, c.bosque);
    y += 8;
  }
  function indicadores(pares, columnas = 4) {
    const gap = 4, width = (ancho - (columnas - 1) * gap) / columnas;
    for (let i = 0; i < pares.length; i += columnas) {
      const fila = pares.slice(i, i + columnas).map(([nombre, valor]) => [dividir(nombre, width - 8, 7.8), dividir(valor, width - 8, 16)]);
      const alto = Math.max(...fila.map(([etiqueta, valor]) => 9 + etiqueta.length * 4 + valor.length * 6.5));
      if (y + alto > limite) nueva('Resumen de la consulta');
      fila.forEach(([etiqueta, valor], j) => {
        const x = margen + j * (width + gap);
        doc.setFillColor(c.suave); doc.roundedRect(x, y, width, alto, 2, 2, 'F');
        etiqueta.forEach((linea, k) => texto(linea, x + 4, y + 5 + 4 * k, 7.8, c.tenue));
        valor.forEach((linea, k) => texto(linea, x + 4, y + 8 + etiqueta.length * 4 + 6.5 * k, 16, c.bosque));
      });
      y += alto + gap;
    }
  }

  async function tabla(titulos, pesos, filas, { nombre, nota, vacio, numericas = [], size = 8 } = {}) {
    const total = pesos.reduce((suma, peso) => suma + peso, 0);
    const anchos = pesos.map(peso => peso / total * ancho);
    const paso = 4.15, relleno = 5.5;
    const envolver = (celdas, tamano) => celdas.map((valor, i) => dividir(valor, anchos[i] - 4.5, tamano));
    const titulosPartidos = envolver(titulos, size);
    const numLineas = celdas => Math.max(1, ...celdas.map(lineas => lineas.length));
    const altoCabecera = numLineas(titulosPartidos) * paso + relleno;
    function pintar(celdas, cursor, cantidad, fondo, tinta, alto, alinear = []) {
      doc.setFillColor(fondo); doc.rect(margen, y, ancho, alto, 'F');
      let x = margen;
      celdas.forEach((lineas, i) => {
        const derecha = alinear.includes(i);
        lineas.slice(cursor, cursor + cantidad).forEach((linea, j) =>
          texto(linea, x + (derecha ? anchos[i] - 2.25 : 2.25), y + 4.5 + j * paso, size, tinta, derecha ? 'right' : 'left'));
        x += anchos[i];
      });
      y += alto;
      doc.setDrawColor(c.borde);
      doc.setLineWidth(0.22);
      doc.line(margen, y, margen + ancho, y);
    }
    const encabezados = () => pintar(titulosPartidos, 0, numLineas(titulosPartidos), c.bosque, c.blanco, altoCabecera, numericas);
    const continuar = () => { nueva(nombre ? nombre + ' · continuación' : 'Continuación de la tabla'); encabezados(); };
    const primera = filas.length ? envolver(filas[0], size) : null;
    const altoPrimera = primera ? numLineas(primera) * paso + relleno : 12;
    if (nombre) subtitulo(nombre, altoCabecera + 2 * paso + relleno + (nota ? dividir(nota, ancho, 8.5).length * 4.5 + 2 : 0));
    if (nota) parrafo(nota);
    if (y + altoCabecera + Math.min(altoPrimera, (limite - inicioPagina - altoCabecera) / 2) > limite) nueva(nombre || 'Detalle de la consulta');
    encabezados();
    if (!filas.length && vacio) {
      y += 3;
      parrafo(vacio, { tono: c.tenue });
    }
    for (const [i, fila] of filas.entries()) {
      if (signal && i % 100 === 0) {
        await new Promise(resolve => setTimeout(resolve, 0));
        cancelarLectura(signal);
      }
      const celdas = i === 0 ? primera : envolver(fila, size);
      const lineas = numLineas(celdas);
      const alto = lineas * paso + relleno;
      if (y + alto > limite && alto <= limite - inicioPagina - altoCabecera) continuar();
      for (let cursor = 0; cursor < lineas;) {
        if (y + paso + relleno > limite) continuar();
        const cantidad = Math.min(lineas - cursor, Math.floor((limite - y - relleno) / paso));
        pintar(celdas, cursor, cantidad, i % 2 ? c.crema : c.blanco, c.tinta, cantidad * paso + relleno, numericas);
        cursor += cantidad;
      }
    }
    y += 6;
  }

  function graficas(figuras, nombre) {
    for (let i = 0; i < figuras.length; i += 4) {
      nueva(nombre);
      const anchoCelda = (ancho - 5) / 2;
      const altoCelda = (limite - y - 5) / 2;
      const width = Math.min(anchoCelda - 4, (altoCelda - 4) * 1000 / 591);
      const height = width * 591 / 1000;
      figuras.slice(i, i + 4).forEach((imagen, j) => {
        const x = margen + (j % 2) * (anchoCelda + 5);
        const arriba = y + Math.floor(j / 2) * (altoCelda + 5);
        doc.setDrawColor(c.borde);
        doc.roundedRect(x, arriba, anchoCelda, altoCelda, 2, 2, 'S');
        doc.addImage(imagen.dataURL, 'PNG', x + (anchoCelda - width) / 2, arriba + (altoCelda - height) / 2, width, height);
      });
    }
  }
  function finalizar() {
    const paginas = doc.getNumberOfPages();
    for (let pagina = 1; pagina <= paginas; pagina += 1) {
      cancelarLectura(signal);
      doc.setPage(pagina);
      doc.setDrawColor(c.borde);
      doc.line(margen, 198, margen + ancho, 198);
      texto(pie, margen, 204, 7.5, c.tenue);
      texto(pagina + ' / ' + paginas, margen + ancho, 204, 7.5, c.tenue, 'right');
    }
    return doc.output('blob');
  }
  cabecera();
  return { parrafo, subtitulo, indicadores, tabla, graficas, finalizar };
}
