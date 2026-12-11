import { normalizarFichaPublica } from './publicApi.mjs';

export const RADIOS_CERCANOS = Object.freeze([5, 10, 25, 50, 75, 100]);
export const RADIO_CERCANOS_INICIAL = 25;
export const CERCANOS_POR_PAGINA = 4;
export const OFFSET_CERCANOS_MAXIMO = 10000;
const invalido = () => new Error('No se pudieron comprobar los resultados cercanos. Actualiza la búsqueda.');
export function validarPunto({ latitud, longitud } = {}) {
  if (!Number.isFinite(latitud) || !Number.isFinite(longitud) || Math.abs(latitud) > 90 || Math.abs(longitud) > 180) {
    throw new Error('No se obtuvo una ubicación válida. Vuelve a solicitarla.');
  }
  return { latitud, longitud };
}

export function crearApiCercanos(cliente) {
  return {
    async buscar({ latitud, longitud, radio = RADIO_CERCANOS_INICIAL, offset = 0 }, { signal } = {}) {
      validarPunto({ latitud, longitud });
      if (!RADIOS_CERCANOS.includes(radio) || !Number.isInteger(offset) || offset < 0 || offset > OFFSET_CERCANOS_MAXIMO) {
        throw new Error('Elige un radio de búsqueda disponible y vuelve a intentarlo.');
      }
      let respuesta;
      try {
        let query = cliente.rpc('listar_meliponarios_cercanos', {
          p_latitud: latitud, p_longitud: longitud, p_radio_km: radio,
          p_limite: CERCANOS_POR_PAGINA + 1, p_offset: offset,
        });
        if (signal) query = query.abortSignal(signal);
        respuesta = await query;
      } catch {
        if (signal?.aborted) throw Object.assign(new Error('Búsqueda cancelada.'), { name: 'AbortError' });
        throw new Error('No se pudieron consultar los meliponarios cercanos. Comprueba la conexión y vuelve a intentarlo.');
      }
      if (signal?.aborted) throw Object.assign(new Error('Búsqueda cancelada.'), { name: 'AbortError' });
      if (respuesta?.error) throw new Error(['PGRST202', '42883'].includes(respuesta.error.code)
        ? 'La búsqueda de meliponarios cercanos todavía no está disponible. Puedes seguir explorando el catálogo.'
        : 'No se pudieron consultar los meliponarios cercanos. Vuelve a intentarlo.');
      const data = respuesta?.data;
      if (!Array.isArray(data) || data.length > CERCANOS_POR_PAGINA + 1) throw invalido();
      const ids = new Set(); let anterior = -1;
      const items = data.map(row => {
        const item = normalizarFichaPublica(row);
        if (!item.informacionTecnicaVerificada || !item.estadoOperativo || item.estadoOperativo === 'fuera_de_operacion' ||
            !Number.isFinite(row.distancia_km) || row.distancia_km < 0 || row.distancia_km > radio + 0.000001 ||
            row.distancia_km < anterior || ids.has(item.id)) throw invalido();
        ids.add(item.id); anterior = row.distancia_km;
        return { ...item, distanciaKm: row.distancia_km };
      });
      const siguienteOffset = offset + CERCANOS_POR_PAGINA;
      return { items: items.slice(0, CERCANOS_POR_PAGINA),
        hayMas: items.length > CERCANOS_POR_PAGINA && siguienteOffset <= OFFSET_CERCANOS_MAXIMO, siguienteOffset };
    },
  };
}

export function distanciaLegible(km) {
  if (!Number.isFinite(km) || km < 0) return 'Distancia no disponible';
  return km < 0.1 ? 'A menos de 100 m' : 'A ' + new Intl.NumberFormat('es-MX', { maximumFractionDigits: 1 }).format(km) + ' km';
}
