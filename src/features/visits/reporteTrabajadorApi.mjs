import { autorizarReporte } from '../reports/reportAccess.mjs';
import { cancelarLectura, leerPaginasRpc } from '../reports/rpcPages.mjs';
import { normalizarVisitasReporte, validarConsultaVisitas } from './reporteCoordinadorModel.mjs';
import { fechaValida, hoyMexico } from './fechasVisita.mjs';
import { validId } from '../territory/territoryApi.mjs';
import { leerCalendarioReporte } from './reportePeriodo.mjs';

const opcional = valor => valor === null || typeof valor === 'string';
const fechaHoraValida = valor => typeof valor === 'string' && fechaValida(valor.slice(0, 10)) && /(?:Z|[+-]\d{2}:?\d{2})$/.test(valor) && Number.isFinite(Date.parse(valor));
export function normalizarAsignacionesTrabajador(rows, consulta) {
  if (!Array.isArray(rows)) throw new Error('La respuesta de asignaciones está incompleta.');
  const vistos = new Set();
  return rows.map(row => {
    if (!validId(row.asignacion_id) || vistos.has(row.asignacion_id) || !validId(row.meliponario_id) ||
        typeof row.nombre_meliponario !== 'string' || !row.nombre_meliponario.trim() || !opcional(row.localidad_nombre) ||
        typeof row.tipo_visita !== 'string' || !row.tipo_visita.trim() || !opcional(row.estado_formulario) ||
        !fechaHoraValida(row.fecha_asignacion) || row.fecha_programada !== null && !fechaValida(row.fecha_programada) ||
        !opcional(row.hora_programada) || row.fecha_programada === null && row.hora_programada !== null ||
        row.hora_programada && !/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?$/.test(row.hora_programada)) throw new Error('Las asignaciones están incompletas o contienen fechas inválidas.');
    vistos.add(row.asignacion_id);
    return { id: row.asignacion_id, meliponarioId: row.meliponario_id, nombre: row.nombre_meliponario.trim(), localidad: row.localidad_nombre?.trim() || null,
      trabajador: null, tipo: row.tipo_visita, estadoAsignacion: 'asignada', estadoFicha: row.estado_formulario,
      fecha: new Date(row.fecha_asignacion).toISOString(), dia: hoyMexico(new Date(row.fecha_asignacion)), fechaProgramada: row.fecha_programada,
      hora: row.hora_programada, enviada: null, aprobada: null };
  }).filter(fila => consulta.todoHistorial || fila.dia >= consulta.inicio && fila.dia <= consulta.fin);
}
export function crearReportesTrabajadorApi(cliente) {
  const autorizar = actor => autorizarReporte(cliente, actor, 4);
  return { autorizar,
    async consultar(actor, entrada, { signal } = {}) {
      const consulta = validarConsultaVisitas(entrada);
      if (!['agenda', 'asignaciones'].includes(consulta.fuente)) throw new Error('Elige tu calendario o tus asignaciones vigentes.');
      cancelarLectura(signal); await autorizar(actor);
      const esAgenda = consulta.fuente === 'agenda';
      const rows = esAgenda ? await leerCalendarioReporte(cliente, 'mis_visitas_tecnicas_calendario', consulta.inicio, consulta.fin, signal)
        : await leerPaginasRpc(cliente, 'mis_visitas_tecnicas_trabajador_detalle', {}, ['fecha_asignacion', 'asignacion_id'], 'asignacion_id', signal);
      // El calendario propio no devuelve trabajador_nombre; su alcance ya es la cuenta autenticada.
      const filas = esAgenda ? normalizarVisitasReporte(rows.map(row => ({ ...row, trabajador_nombre: null })), consulta) : normalizarAsignacionesTrabajador(rows, consulta);
      cancelarLectura(signal); await autorizar(actor);
      return { actor, rol: 4, consulta, meliponario: null, filas, fechaConsulta: new Date().toISOString() };
    },
  };
}
