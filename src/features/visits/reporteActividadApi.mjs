import { autorizarReporte } from '../reports/reportAccess.mjs';
import { cancelarLectura, errorLectura, leerPaginasRpc } from '../reports/rpcPages.mjs';
import { validId } from '../territory/territoryApi.mjs';
import { fechaValida } from './fechasVisita.mjs';
import { normalizarAsignacionesTrabajador } from './reporteTrabajadorApi.mjs';
import { normalizarVisitasReporte, validarConsultaVisitas } from './reporteCoordinadorModel.mjs';
import { leerCalendarioReporte } from './reportePeriodo.mjs';
import { normalizarTecnicaReporte } from './reporteActividadModel.mjs';

const incompleto = () => new Error('El contexto de actividad está incompleto o cambió durante la lectura. Actualiza la consulta.');
const texto = x => typeof x === 'string' && x.trim();
async function filasTabla(cliente, tabla, campos, filtros, signal) {
  const filas = [], ids = new Set(); let total = null;
  while (total === null || filas.length < total) {
    cancelarLectura(signal);
    let q = cliente.from(tabla).select(campos, { count: 'exact' }).order('id');
    for (const [campo, valor] of Object.entries(filtros)) q = q.eq(campo, valor);
    q = q.range(filas.length, filas.length + 99); if (signal) q = q.abortSignal(signal);
    const r = await q; cancelarLectura(signal);
    if (r.error) throw errorLectura(r.error);
    if (!Array.isArray(r.data) || !Number.isSafeInteger(r.count) || r.count < 0 || total !== null && total !== r.count || filas.length + r.data.length > r.count || !r.data.length && filas.length < r.count) throw incompleto();
    total = r.count;
    for (const f of r.data) { if (!validId(f.id) || ids.has(f.id)) throw incompleto(); ids.add(f.id); filas.push(f); }
  }
  return filas;
}
async function bandeja(cliente, rol, estado, signal) {
  const filas = [], ids = new Set(); let total = null, zonas = null;
  while (total === null || filas.length < total) {
    cancelarLectura(signal);
    let q = cliente.rpc('km_campo_bandeja', { p_estado: estado, p_busqueda: '', p_offset: filas.length, p_limite: 100 }); if (signal) q = q.abortSignal(signal);
    const { data: d, error } = await q; cancelarLectura(signal); if (error) throw errorLectura(error);
    if (!d || Number(d.rol_id) !== rol || !Number.isSafeInteger(d.total) || d.total < 0 || !Array.isArray(d.solicitudes) || !Array.isArray(d.zonas) ||
        total !== null && d.total !== total || d.solicitudes.length !== Math.min(100, d.total - filas.length) || d.zonas.some(z => !validId(z.id) || !texto(z.nombre))) throw incompleto();
    total = d.total;
    const lista = d.zonas.map(z => ({ id: z.id, nombre: z.nombre })).sort((a, b) => a.id.localeCompare(b.id));
    if (zonas && JSON.stringify(zonas) !== JSON.stringify(lista)) throw incompleto(); zonas = lista;
    for (const f of d.solicitudes) {
      if (!validId(f.id) || ids.has(f.id) || !(estado === 'pendientes' ? ['enviada', 'en_revision'] : ['aprobada']).includes(f.estado)) throw incompleto();
      ids.add(f.id); filas.push(f.id);
    }
  }
  return { total, zonas };
}
export function crearActividadApi(cliente) {
  return {
    async consultar(actor, rol, entrada, { signal } = {}) {
      const consulta = validarConsultaVisitas(entrada);
      if (![3, 4].includes(rol) || consulta.fuente !== 'actividad') throw new Error('Elige el reporte de actividad de tu cuenta.');
      cancelarLectura(signal); await autorizarReporte(cliente, actor, rol);
      const [cal, propias, pendientes, aprobadas, agendaRaw, gruposRaw, revisiones] = await Promise.all([
        leerCalendarioReporte(cliente, rol === 4 ? 'mis_visitas_tecnicas_calendario' : 'coord_calendario_visitas_tecnicas', consulta.inicio, consulta.fin, signal),
        rol === 4 ? leerPaginasRpc(cliente, 'mis_visitas_tecnicas_trabajador_detalle', {}, ['fecha_asignacion', 'asignacion_id'], 'asignacion_id', signal) : [],
        bandeja(cliente, rol, 'pendientes', signal), bandeja(cliente, rol, 'aprobada', signal),
        rol === 3 ? leerPaginasRpc(cliente, 'coord_agenda_visitas_tecnicas', {}, ['meliponario_id'], 'meliponario_id', signal) : [],
        rol === 3 ? filasTabla(cliente, 'grupos_trabajo', 'id,nombre,zona_id,coordinador_id,activo', { coordinador_id: actor, activo: true }, signal) : [],
        leerPaginasRpc(cliente, rol === 3 ? 'coord_bandeja_formularios_tecnicos' : 'mis_formularios_tecnicos_trabajador', {}, ['asignacion_id'], rol === 3 ? 'visita_tecnica_id' : 'asignacion_id', signal),
      ]);
      if (JSON.stringify(pendientes.zonas) !== JSON.stringify(aprobadas.zonas)) throw incompleto();
      const zonas = pendientes.zonas;
      const agenda = agendaRaw.map(a => {
        if (!texto(a.nombre) || !texto(a.localidad) || !validId(a.zona_id) || !texto(a.zona_nombre) || !texto(a.estado_tecnico) || typeof a.verificado_tecnicamente !== 'boolean' ||
            a.asignacion_activa_id !== null && !validId(a.asignacion_activa_id) || a.fecha_programada !== null && !fechaValida(a.fecha_programada)) throw incompleto();
        return { meliponarioId: a.meliponario_id, asignacionId: a.asignacion_activa_id, nombre: a.nombre, localidad: a.localidad, zona: a.zona_nombre, etapa: a.estado_tecnico, verificado: a.verificado_tecnicamente, fechaProgramada: a.fecha_programada };
      });
      const trabajadores = new Set();
      const grupos = await Promise.all(gruposRaw.map(async g => {
        if (g.coordinador_id !== actor || g.activo !== true || !texto(g.nombre) || !validId(g.zona_id)) throw incompleto();
        const miembros = await leerPaginasRpc(cliente, 'coord_mis_grupos_trabajadores', {}, ['usuario_id'], 'usuario_id', signal, { grupo_id: g.id });
        const nombres = miembros.map(m => { if (m.grupo_id !== g.id || !validId(m.usuario_id) || !texto(m.nombre)) throw incompleto(); trabajadores.add(m.usuario_id); return [m.nombre, m.apellidos].filter(Boolean).join(' '); });
        return { nombre: g.nombre, zona: zonas.find(z => z.id === g.zona_id)?.nombre || 'Zona no consultable', trabajadores: nombres };
      }));
      const programadas = normalizarVisitasReporte(cal.map(f => rol === 4 ? { ...f, trabajador_nombre: null } : f), { ...consulta, fuente: 'agenda' });
      const activas = rol === 4 ? normalizarAsignacionesTrabajador(propias, { todoHistorial: true }) : [];
      const porId = new Map(programadas.map(f => [f.id, { ...f, fechaProgramada: f.fecha, fechaAsignacion: null }]));
      for (const f of activas) {
        const anterior = porId.get(f.id);
        if (anterior) {
          if (anterior.fechaProgramada !== f.fechaProgramada || anterior.estadoFicha !== f.estadoFicha || anterior.meliponarioId !== f.meliponarioId) throw incompleto();
          porId.set(f.id, { ...anterior, fechaAsignacion: f.fecha });
        } else if (f.fechaProgramada === null && f.dia >= consulta.inicio && f.dia <= consulta.fin) porId.set(f.id, { ...f, fechaAsignacion: f.fecha });
      }
      const filas = [...porId.values()].sort((a, b) => a.dia.localeCompare(b.dia) || a.id.localeCompare(b.id));
      const ids = new Set(filas.map(f => f.id)), referencias = new Map();
      for (const r of revisiones) {
        if (!validId(r.asignacion_id) || !validId(r.meliponario_id) || !texto(r.nombre_meliponario) || r.visita_tecnica_id !== null && !validId(r.visita_tecnica_id)) throw incompleto();
        if (ids.has(r.asignacion_id) && r.visita_tecnica_id) referencias.set(r.asignacion_id, r);
      }
      const fichas = [];
      // Lotes pequeños: sin disparar una solicitud simultánea por cada ficha.
      const refs = [...referencias.values()];
      for (let i = 0; i < refs.length; i += 4) {
        const lote = await Promise.all(refs.slice(i, i + 4).map(async ref => {
          cancelarLectura(signal); let q = cliente.rpc('obtener_formulario_tecnico', { p_visita_tecnica_id: ref.visita_tecnica_id }); if (signal) q = q.abortSignal(signal);
          const { data, error } = await q; if (error) throw errorLectura(error);
          return normalizarTecnicaReporte(data, ref, actor, rol);
        })); fichas.push(...lote);
      }
      for (const fila of filas) fila.especiesTecnicas = fichas.find(f => f.asignacionId === fila.id)?.especies.map(e => e.id) || [];
      cancelarLectura(signal); await autorizarReporte(cliente, actor, rol); cancelarLectura(signal);
      return { actor, rol, consulta, filas, fichas, meliponario: null, fechaConsulta: new Date().toISOString(),
        contexto: { zonas, grupos, trabajadores: trabajadores.size, agenda, solicitudesPendientes: pendientes.total, solicitudesAprobadas: aprobadas.total,
          asignacionesActivas: rol === 4 ? activas.length : agenda.filter(a => a.asignacionId).length,
          sinProgramarActuales: rol === 4 ? activas.filter(a => a.fechaProgramada === null).length : agenda.filter(a => a.asignacionId && !a.fechaProgramada).length,
          fichasEnBandeja: revisiones.filter(r => ['enviada', 'en_revision', 'correccion'].includes(r.estado)).length } };
    },
  };
}
