import { fechaValida, fechaVisible } from './fechasVisita.mjs';
import { validId } from '../territory/territoryApi.mjs';
import { crearMapaColores } from '../research/researchCharts.mjs';

const fallo = () => new Error('El detalle técnico está incompleto o cambió. Actualiza la consulta.');
const opciones = { aluminio: 'Lámina de aluminio', carton: 'Cartón', plastico: 'Plástico', asbesto: 'Lámina de asbesto', palma_guano_zacate: 'Palma, guano o zacate',
  propoleo_natural: 'Propóleo natural', cinta_adhesiva: 'Cinta adhesiva', manguera_bomba_vacio: 'Manguera o bomba de vacío', perforacion_escurrimiento: 'Perforación y escurrimiento' };
const legible = valor => valor == null ? 'Sin respuesta registrada' : typeof valor === 'boolean' ? valor ? 'Sí' : 'No' : opciones[valor] || String(valor).replaceAll('_', ' ');
const preguntas = {
  material_techo: 'Material del techo', material_piso: 'Material del piso', sella_orilla_tapa: '¿Sella la orilla de la tapa?',
  material_sellado_tapa: 'Material para sellar la tapa', usa_material_bajo_tapa: '¿Utiliza material bajo la tapa?',
  material_bajo_tapa: 'Material bajo la tapa', alimenta_temporada: '¿Alimenta en lluvias, nortes o debilidad?', metodo_cosecha: 'Método de cosecha',
};
export function normalizarTecnicaReporte(data, referencia, actor, rol) {
  const v = data?.visita, a = data?.asignacion;
  if (!v || !a || v.id !== referencia.visita_tecnica_id || a.id !== referencia.asignacion_id || v.asignacion_id !== a.id ||
      a.meliponario_id !== referencia.meliponario_id || rol === 4 && a.trabajador_id !== actor || !Array.isArray(data.especies) ||
      !Array.isArray(data.alimentacion) || !Array.isArray(data.respuestas) || typeof v.estado !== 'string' || !v.estado.trim() ||
      v.estado !== (referencia.estado_formulario ?? referencia.estado) || ![null, undefined].includes(v.fecha_visita) && !fechaValida(v.fecha_visita)) throw fallo();
  const vistos = new Set();
  const especies = data.especies.map(e => {
    if (!validId(e.especie_id) || vistos.has(e.especie_id) || typeof e.nombre_cientifico !== 'string' || !e.nombre_cientifico.trim() ||
        ![e.cantidad_cajas, e.cantidad_jobones].every(n => n === null || Number.isSafeInteger(n) && n >= 0)) throw fallo();
    vistos.add(e.especie_id);
    return { id: e.especie_id, nombre: e.nombre_comun?.trim() || e.nombre_cientifico, cientifico: e.nombre_cientifico, cajas: e.cantidad_cajas, jobones: e.cantidad_jobones };
  });
  const multiples = new Map();
  for (const r of data.respuestas) {
    if (typeof r.pregunta !== 'string' || typeof r.opcion !== 'string') throw fallo();
    const opciones = multiples.get(r.pregunta) || [];
    opciones.push(legible(r.opcion) + (r.respuesta_otro ? ': ' + legible(r.respuesta_otro) : '')); multiples.set(r.pregunta, opciones);
  }
  const respuestas = Object.entries(preguntas).map(([campo, pregunta]) => {
    if (multiples.has(campo)) return [pregunta, multiples.get(campo).join('; ')];
    if (campo === 'material_sellado_tapa' && v.sella_orilla_tapa === false || campo === 'material_bajo_tapa' && v.usa_material_bajo_tapa === false) return [pregunta, 'No aplica'];
    const valor = v[campo];
    if (valor != null && !['boolean', 'string'].includes(typeof valor)) throw fallo();
    return [pregunta, legible(valor) + (valor === 'otro' && v[campo + '_otro'] ? ': ' + legible(v[campo + '_otro']) : '')];
  });
  for (const r of data.alimentacion) {
    if (typeof r.tipo !== 'string' || typeof r.opcion !== 'string') throw fallo();
    respuestas.push(['Alimentación ' + legible(r.tipo), legible(r.opcion) + (r.detalle_otro ? ': ' + legible(r.detalle_otro) : '')]);
  }
  for (const [pregunta, opciones] of multiples) if (!Object.hasOwn(preguntas, pregunta)) respuestas.push([legible(pregunta), opciones.join('; ')]);
  if (v.observaciones_generales != null && typeof v.observaciones_generales !== 'string') throw fallo();
  respuestas.push(['Observaciones técnicas del trabajador', legible(v.observaciones_generales)]);
  return { asignacionId: a.id, nombre: referencia.nombre_meliponario, estado: v.estado, fecha: v.fecha_visita || null, especies, respuestas };
}
export function resumenTecnico(fichas) {
  const grupos = new Map();
  for (const f of fichas) for (const e of f.especies) {
    const anterior = grupos.get(e.id) || { id: e.id, nombre: e.nombre, cientifico: e.cientifico, cajas: 0, jobones: 0, datosCajas: 0, datosJobones: 0 };
    if (e.cajas !== null) { anterior.cajas += e.cajas; anterior.datosCajas++; }
    if (e.jobones !== null) { anterior.jobones += e.jobones; anterior.datosJobones++; }
    if (!Number.isSafeInteger(anterior.cajas) || !Number.isSafeInteger(anterior.jobones)) throw fallo();
    grupos.set(e.id, anterior);
  }
  return [...grupos.values()].map(e => ({ ...e, cajas: e.datosCajas ? e.cajas : null, jobones: e.datosJobones ? e.jobones : null }));
}
export function graficasTecnicas(fichas, tipos = {}, paletas = {}) {
  const especies = resumenTecnico(fichas);
  return ['cajas', 'jobones'].map(medida => ({ id: 'tecnicas_' + medida, titulo: (medida === 'cajas' ? 'Cajas' : 'Jobones') + ' observados por especie',
    unidad: medida === 'cajas' ? 'Cajas observadas' : 'Jobones observados', etiquetaCentro: medida, tipo: tipos['tecnicas_' + medida] || 'horizontal',
    filas: especies.map(e => ({ ...e, total: e[medida] })), colores: paletas['tecnicas_' + medida] || crearMapaColores([...especies.map(e => e.id), 'otras']),
    nota: 'Suma de las fichas con detalle disponible del alcance. Una visita repetida al mismo meliponario es otra observación; estos datos no son un inventario vigente ni un conteo de abejas individuales.' }));
}
export function tablasActividad(reporte, etiquetaEstado = String) {
  if (!reporte.contexto) return [];
  const c = reporte.contexto;
  const tablas = [{ titulo: 'Contexto actual de la cuenta', encabezados: ['Indicador', 'Valor'], anchos: [125, 144],
    filas: [['Zonas activas consultables', c.zonas.length], ['Asignaciones vigentes', c.asignacionesActivas], ['Vigentes sin programar', c.sinProgramarActuales],
      ['Solicitudes básicas pendientes en bandeja', c.solicitudesPendientes], ['Solicitudes básicas aprobadas en bandeja', c.solicitudesAprobadas],
      ...(reporte.rol === 3 ? [['Equipos activos', c.grupos.length], ['Trabajadores distintos en equipos', c.trabajadores], ['Meliponarios en agenda', c.agenda.length], ['Pendientes de primera visita', c.agenda.filter(a => a.etapa === 'primera_visita_pendiente').length], ['Verificados técnicamente', c.agenda.filter(a => a.verificado).length], ['Fichas en bandeja de revisión', c.fichasEnBandeja]] : [])],
    nota: 'Situación actual de la cuenta, independiente del período y de la selección de visitas. No son resultados históricos del período.' }];
  if (c.grupos.length) tablas.push({ titulo: 'Equipos actuales', encabezados: ['Equipo', 'Zona', 'Trabajadores'], anchos: [82, 67, 120], filas: c.grupos.map(g => [g.nombre, g.zona, g.trabajadores.join(', ') || 'Sin integrantes consultables']) });
  if (c.agenda.length) tablas.push({ titulo: 'Agenda territorial actual', encabezados: ['Meliponario', 'Localidad', 'Zona', 'Etapa técnica'], anchos: [78, 60, 55, 76], filas: c.agenda.map(a => [a.nombre, a.localidad, a.zona, etiquetaEstado(a.etapa)]), nota: 'Situación actual. Puede contener meliponarios sin visitas en el período seleccionado.' });
  const fichas = reporte.fichas || [];
  tablas.push({ titulo: 'Cobertura del detalle técnico', encabezados: ['Detalle', 'Cantidad'], anchos: [170, 99], filas: [['Visitas del alcance', reporte.filas.length], ['Fichas con detalle consultable', fichas.length], ['Visitas sin detalle técnico en las consultas disponibles', reporte.filas.length - fichas.length]], nota: 'La ausencia de un detalle en estas consultas no demuestra que la ficha no exista o esté vacía.' });
  if (fichas.length) {
    tablas.push({ titulo: 'Especies observadas en las fichas', encabezados: ['Meliponario', 'Visita / estado', 'Especie', 'Cajas', 'Jobones'], anchos: [72, 60, 89, 24, 24],
      filas: fichas.flatMap(f => f.especies.length ? f.especies.map(e => [f.nombre, fechaVisible(f.fecha) + ' · ' + etiquetaEstado(f.estado), e.nombre + ' · ' + e.cientifico, e.cajas, e.jobones]) : [[f.nombre, fechaVisible(f.fecha) + ' · ' + etiquetaEstado(f.estado), 'Sin especies registradas en esta ficha', null, null]]) });
    tablas.push({ titulo: 'Prácticas de manejo registradas', encabezados: ['Meliponario / visita', 'Pregunta', 'Respuesta'], anchos: [78, 91, 100], filas: fichas.flatMap(f => f.respuestas.map(([p, r]) => [f.nombre + ' · ' + fechaVisible(f.fecha), p, r])) });
  }
  return tablas;
}
