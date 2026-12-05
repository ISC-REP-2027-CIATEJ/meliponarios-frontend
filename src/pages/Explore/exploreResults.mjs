export const TARJETAS_POR_PAGINA = 20;

export function mismaArea(anterior, actual) {
  return anterior !== null && anterior.zoom === actual.zoom &&
    ['sur', 'norte', 'oeste', 'este'].every(lado => Math.abs(anterior[lado] - actual[lado]) < 1e-7);
}

export function dentroDelArea([latitud, longitud], area) {
  if (!area || latitud < area.sur || latitud > area.norte) return false;
  // Leaflet puede devolver longitudes de una copia del mundo, fuera de ±180°.
  const distancia = ((longitud - area.oeste) % 360 + 360) % 360;
  return distancia <= area.este - area.oeste + 1e-9;
}

export function paginasNumeradas(pagina, total) {
  return [...new Set([1, pagina - 1, pagina, pagina + 1, total])]
    .filter(numero => numero >= 1 && numero <= total)
    .sort((a, b) => a - b);
}
