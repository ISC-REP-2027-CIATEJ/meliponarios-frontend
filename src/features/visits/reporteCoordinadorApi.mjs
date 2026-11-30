import { validId } from '../territory/territoryApi.mjs';
import { normalizarVisitasReporte, validarConsultaVisitas } from './reporteCoordinadorModel.mjs';

const incompleta = () => new Error('No se pudo comprobar que la consulta esté completa. Actualiza antes de generar el reporte.');
const esAborto = signal => { if (signal?.aborted) throw Object.assign(new Error('Consulta cancelada.'), { name: 'AbortError' }); };
export function crearReportesCoordinadorApi(cliente) {
  async function autorizar(usuario) {
    if (!cliente || !validId(usuario)) throw new Error('Inicia sesión como coordinador para consultar sus reportes.');
    const sesion = await cliente.auth.getUser();
    if (sesion.error || sesion.data?.user?.id !== usuario) throw new Error('La sesión cambió. Vuelve a iniciar sesión antes de continuar.');
    const perfil = await cliente.from('perfiles').select('id,rol_id,activo').eq('id', usuario).maybeSingle();
    if (perfil.error || perfil.data?.id !== usuario || perfil.data.activo !== true || Number(perfil.data.rol_id) !== 3) throw new Error('El reporte requiere una cuenta de coordinador activa.');
  }
  async function lista(nombre, args, orden, campoId, signal) {
    const filas = [], vistos = new Set();
    let total = null;
    while (total === null || filas.length < total) {
      esAborto(signal);
      let consulta = cliente.rpc(nombre, args, { count: 'exact' });
      for (const [campo, ascending] of orden) consulta = consulta.order(campo, { ascending });
      consulta = consulta.range(filas.length, filas.length + 99);
      if (signal && typeof consulta.abortSignal === 'function') consulta = consulta.abortSignal(signal);
      const respuesta = await consulta;
      esAborto(signal);
      if (respuesta.error) {
        if (['PGRST202', '42883'].includes(respuesta.error.code)) throw new Error('La consulta de visitas todavía no está disponible. Consulta con el responsable del backend.');
        if (respuesta.error.code === '42501') throw new Error('Tu cuenta ya no tiene acceso a estas visitas.');
        throw new Error('No se pudieron consultar las visitas. Intenta actualizar.');
      }
      if (!Array.isArray(respuesta.data) || !Number.isSafeInteger(respuesta.count) || respuesta.count < 0) throw incompleta();
      if (total === null) total = respuesta.count;
      if (total !== respuesta.count) throw new Error('Las visitas cambiaron durante la consulta. Actualiza para obtener el reporte completo.');
      if (!respuesta.data.length && filas.length < total || filas.length + respuesta.data.length > total) throw incompleta();
      for (const fila of respuesta.data) {
        if (!validId(fila[campoId]) || vistos.has(fila[campoId])) throw incompleta();
        vistos.add(fila[campoId]); filas.push(fila);
      }
      if (!total) return [];
    }
    return filas;
  }
  async function catalogo(usuario, signal) {
    await autorizar(usuario);
    const filas = await lista('coord_agenda_visitas_tecnicas', {}, [['meliponario_id', true]], 'meliponario_id', signal);
    await autorizar(usuario);
    return filas.map(fila => {
      if (typeof fila.nombre !== 'string' || !fila.nombre.trim() || fila.localidad !== null && typeof fila.localidad !== 'string') throw incompleta();
      return { id: fila.meliponario_id, nombre: fila.nombre.trim(), localidad: fila.localidad?.trim() || null };
    }).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }
  return {
    autorizar, catalogo,
    async consultar(usuario, entrada, { signal } = {}) {
      const consulta = validarConsultaVisitas(entrada);
      if (!['agenda', 'historial'].includes(consulta.fuente)) throw new Error('Elige una consulta del coordinador.');
      esAborto(signal); await autorizar(usuario);
      let meliponario = null, rows;
      if (consulta.fuente === 'agenda') {
        rows = await lista('coord_calendario_visitas_tecnicas', { p_fecha_inicio: consulta.inicio, p_fecha_fin: consulta.fin }, [['fecha_programada', true], ['asignacion_id', true]], 'asignacion_id', signal);
      } else {
        const registros = await catalogo(usuario, signal);
        meliponario = registros.find(registro => registro.id === consulta.meliponario);
        if (!meliponario) throw new Error('El meliponario ya no aparece entre los que puedes consultar. Actualiza la lista.');
        rows = await lista('coord_historial_visitas_tecnicas', { p_meliponario_id: consulta.meliponario }, [['fecha_asignacion', false], ['asignacion_id', false]], 'asignacion_id', signal);
      }
      const filas = normalizarVisitasReporte(rows, consulta, meliponario);
      esAborto(signal); await autorizar(usuario);
      return { actor: usuario, consulta, meliponario, filas, fechaConsulta: new Date().toISOString() };
    },
  };
}
