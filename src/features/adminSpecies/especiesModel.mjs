import { validId } from '../territory/territoryApi.mjs';
import { normalizar } from '../adminUsers/adminUsersModel.mjs';
import { rutaMedioEspecie } from './mediosEspecie.mjs';

export const ADMIN_ESPECIES_ROUTE = 'administracion/especies';
export const ESPECIES_POR_PAGINA = 12;
const longitud = value => Array.from(value).length;

export class CatalogoEspeciesError extends Error {
  constructor(message, code = 'CATALOGO_ERROR', bloqueante = false, incierto = false) {
    super(message); this.name = 'CatalogoEspeciesError';
    this.code = code; this.bloqueante = bloqueante; this.incierto = incierto;
  }
}
export const respuestaCatalogoInvalida = () => new CatalogoEspeciesError(
  'No se pudo verificar el catálogo. Actualiza antes de continuar.', 'RESPUESTA_INVALIDA', true);

export function prepararNombresEspecie({ nombreCientifico, nombreComun = '' } = {}) {
  if (typeof nombreCientifico !== 'string' || typeof nombreComun !== 'string') {
    throw new CatalogoEspeciesError('Revisa los nombres de la especie.', 'NOMBRES_INVALIDOS');
  }
  const cientifico = nombreCientifico.trim(), comun = nombreComun.trim();
  if (longitud(cientifico) < 3 || longitud(cientifico) > 180) {
    throw new CatalogoEspeciesError('El nombre científico debe tener entre 3 y 180 caracteres.', 'NOMBRES_INVALIDOS');
  }
  if (longitud(comun) > 180) {
    throw new CatalogoEspeciesError('El nombre común admite hasta 180 caracteres.', 'NOMBRES_INVALIDOS');
  }
  return { p_nombre_cientifico: cientifico, p_nombre_comun: comun || null };
}

export function normalizarEspecie(row) {
  if (!row || !validId(row.id) || typeof row.activo !== 'boolean' ||
      typeof row.nombre_cientifico !== 'string' || !row.nombre_cientifico.trim() ||
      row.nombre_comun !== null && typeof row.nombre_comun !== 'string' ||
      ![row.fecha_creacion, row.fecha_actualizacion].every(d => typeof d === 'string' && Number.isFinite(Date.parse(d)))) {
    throw respuestaCatalogoInvalida();
  }
  const datos = { id: row.id, nombre_cientifico: row.nombre_cientifico, nombre_comun: row.nombre_comun,
    activo: row.activo, fecha_creacion: row.fecha_creacion, fecha_actualizacion: row.fecha_actualizacion };
  if (Object.hasOwn(row, 'imagen_storage') || Object.hasOwn(row, 'audio_storage')) {
    for (const tipo of ['imagen', 'audio']) {
      const campo = tipo + '_storage', ruta = row[campo];
      if (ruta !== null && !rutaMedioEspecie(row.id, tipo, ruta)) throw respuestaCatalogoInvalida();
      datos[campo] = ruta;
    }
  }
  return Object.freeze(datos);
}

export function filtrarEspecies(rows, busqueda = '', estado = 'todas') {
  const texto = normalizar(busqueda);
  return rows.filter(row => (estado === 'todas' || row.activo === (estado === 'activas')) &&
    normalizar(row.nombre_cientifico + ' ' + (row.nombre_comun || '')).includes(texto))
    .sort((a, b) => a.nombre_cientifico.localeCompare(b.nombre_cientifico, 'es-MX') || a.id.localeCompare(b.id));
}
