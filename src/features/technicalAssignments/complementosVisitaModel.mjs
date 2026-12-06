import { validId } from '../territory/territoryApi.mjs';

export const BUCKET_EVIDENCIAS = 'kaabmap-evidencias-visitas';
export const VIGENCIA_EVIDENCIAS = 120;
export const CAMPOS_MONITOREO = Object.freeze([
  ['condicion_observada', 'Condición observada'],
  ['plagas_problemas', 'Plagas y problemas'],
  ['actividades_realizadas', 'Actividades realizadas'],
  ['observaciones', 'Observaciones'],
  ['recomendaciones', 'Recomendaciones'],
]);
export const TIPOS_VISITA = Object.freeze({ levantamiento_tecnico: 'Primera visita técnica', seguimiento: 'Seguimiento', correccion_datos: 'Corrección de datos' });
const estados = ['borrador', 'correccion', 'enviada', 'en_revision', 'aprobada'];
const objeto = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const fecha = x => typeof x === 'string' && Number.isFinite(Date.parse(x));
export const respuestaInvalida = () => new Error('Los datos recibidos no corresponden a esta visita. Actualiza la consulta antes de continuar.');

export function normalizarFichaVisita(data, { visita, asignacion, meliponario }) {
  if (!objeto(data) || !objeto(data.visita) || !objeto(data.asignacion) || !validId(visita) ||
      data.visita.id !== visita || !validId(data.asignacion.id) || data.visita.asignacion_id !== data.asignacion.id ||
      !validId(data.asignacion.meliponario_id) || !estados.includes(data.visita.estado) ||
      asignacion && data.asignacion.id !== asignacion || meliponario && data.asignacion.meliponario_id !== meliponario ||
      !['especies', 'alimentacion', 'respuestas', 'revisiones'].every(k => Array.isArray(data[k]))) throw respuestaInvalida();
  return { ficha: data, respuestas: data.respuestas };
}

export function normalizarMonitoreo(data) {
  if (data === null) return null; // Una consulta correcta puede no tener un monitoreo capturado todavía.
  if (!objeto(data) || !CAMPOS_MONITOREO.every(([k]) => Object.hasOwn(data, k) && (data[k] === null || typeof data[k] === 'string')) ||
      !validId(data.capturado_por) || !fecha(data.creado_en) || !fecha(data.actualizado_en)) throw respuestaInvalida();
  return Object.fromEntries([...CAMPOS_MONITOREO.map(([k]) => [k, data[k]]), ['actualizadoEn', data.actualizado_en]]);
}

export function normalizarEvidencias(data, visita) {
  if (!validId(visita) || !Array.isArray(data) || data.length > 20) throw respuestaInvalida();
  const ids = new Set(), posiciones = new Set();
  const extensiones = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  return data.map(row => {
    if (!objeto(row) || !validId(row.id) || row.visita_tecnica_id !== visita || !validId(row.cargada_por) ||
        !Object.hasOwn(extensiones, row.tipo_mime) || !Number.isInteger(row.posicion) || row.posicion < 1 || row.posicion > 20 ||
        row.ruta_storage !== `visitas/${visita}/${row.id}.${extensiones[row.tipo_mime]}` || !fecha(row.fecha_creacion) ||
        ids.has(row.id) || posiciones.has(row.posicion)) throw respuestaInvalida();
    ids.add(row.id); posiciones.add(row.posicion);
    return { id: row.id, posicion: row.posicion, ruta: row.ruta_storage, fecha: row.fecha_creacion };
  }).sort((a, b) => a.posicion - b.posicion);
}

export function urlEvidenciaSegura(value, ruta, origen) {
  try {
    const url = new URL(value), base = new URL(origen);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    return !url.username && !url.password && url.origin === base.origin &&
      (url.protocol === 'https:' || local && url.protocol === 'http:') &&
      decodeURIComponent(url.pathname) === `/storage/v1/object/sign/${BUCKET_EVIDENCIAS}/${ruta}` &&
      Boolean(url.searchParams.get('token')) ? url.href : null;
  } catch { return null; }
}

export function tiposPermitidos(registro) {
  if (registro?.puede_programar !== true || registro.asignacion_activa_id !== null) return [];
  return registro.verificado_tecnicamente === true ? ['seguimiento', 'correccion_datos']
    : registro.verificado_tecnicamente === false ? ['levantamiento_tecnico'] : [];
}

export function normalizarHistorialVisitas(rows, referencias, meliponario) {
  if (!validId(meliponario) || !Array.isArray(rows) || !Array.isArray(referencias)) throw respuestaInvalida();
  const fichas = new Map(), vistas = new Set(), idsFicha = new Set(), visitasHistorial = new Set();
  for (const ref of referencias) {
    if (!validId(ref.asignacion_id) || !validId(ref.visita_tecnica_id) || ref.meliponario_id !== meliponario ||
        !['enviada', 'en_revision'].includes(ref.estado) ||
        fichas.has(ref.asignacion_id) || idsFicha.has(ref.visita_tecnica_id)) throw respuestaInvalida();
    fichas.set(ref.asignacion_id, ref.visita_tecnica_id); idsFicha.add(ref.visita_tecnica_id);
  }
  return rows.map(row => {
    if (!validId(row.asignacion_id) || vistas.has(row.asignacion_id) || !fecha(row.fecha_asignacion) ||
        !['asignada', 'completada', 'cancelada'].includes(row.estado_asignacion) ||
        row.estado_formulario !== null && !estados.includes(row.estado_formulario) ||
        row.visita_tecnica_id != null && (!validId(row.visita_tecnica_id) || row.estado_formulario === null)) throw respuestaInvalida();
    vistas.add(row.asignacion_id);
    const visitaId = row.estado_formulario && row.estado_formulario !== 'borrador'
      ? row.visita_tecnica_id || fichas.get(row.asignacion_id) || null : null;
    if (row.visita_tecnica_id && fichas.has(row.asignacion_id) && row.visita_tecnica_id !== fichas.get(row.asignacion_id)) throw respuestaInvalida();
    if (visitaId && visitasHistorial.has(visitaId)) throw respuestaInvalida();
    if (visitaId) visitasHistorial.add(visitaId);
    return { ...row, visita_tecnica_id: visitaId };
  }).sort((a, b) => b.fecha_asignacion.localeCompare(a.fecha_asignacion) || b.asignacion_id.localeCompare(a.asignacion_id));
}
