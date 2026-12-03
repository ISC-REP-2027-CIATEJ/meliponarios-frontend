import { validId } from '../territory/territoryApi.mjs';
import { BUCKET_EVIDENCIAS, VIGENCIA_EVIDENCIAS, normalizarEvidencias, normalizarFichaVisita, normalizarHistorialVisitas, normalizarMonitoreo, respuestaInvalida, urlEvidenciaSegura } from './complementosVisitaModel.mjs';

const cancelar = signal => { if (signal?.aborted) throw Object.assign(new Error('Consulta cancelada.'), { name: 'AbortError' }); };
function errorLectura(error, bloque) {
  if (error?.code === '42501') return new Error('Tu cuenta ya no tiene permiso para consultar esta visita. Actualiza y comprueba tu sesión.');
  if (['PGRST202', '42883'].includes(error?.code)) return new Error('La consulta de ' + bloque + ' todavía no está disponible. Comunícalo al responsable del sistema.');
  return new Error('No se pudo consultar ' + bloque + '. Actualiza para volver a intentarlo.');
}

export function crearComplementosVisitaApi(cliente, { origenAlmacenamiento = '', ahora = () => Date.now() } = {}) {
  async function autorizar(actor, rol, signal) {
    cancelar(signal);
    if (!cliente || !validId(actor) || ![3, 4].includes(rol)) throw new Error('Esta consulta requiere una cuenta de coordinación o trabajo de campo.');
    const sesion = await cliente.auth.getUser(); cancelar(signal);
    if (sesion.error || sesion.data?.user?.id !== actor) throw new Error('La sesión cambió. Vuelve a iniciar sesión.');
    let query = cliente.from('perfiles').select('id,rol_id,activo').eq('id', actor);
    if (signal) query = query.abortSignal(signal);
    const perfil = await query.maybeSingle(); cancelar(signal);
    if (perfil.error || perfil.data?.id !== actor || perfil.data.activo !== true || Number(perfil.data.rol_id) !== rol) throw new Error('Esta consulta requiere una cuenta activa del rol correspondiente.');
  }
  async function rpc(nombre, args, bloque, signal) {
    cancelar(signal);
    let query = cliente.rpc(nombre, args);
    if (signal) query = query.abortSignal(signal);
    let result;
    try { result = await query; } catch { cancelar(signal); throw errorLectura(null, bloque); }
    cancelar(signal);
    if (result.error) throw errorLectura(result.error, bloque);
    return result.data;
  }
  async function lista(nombre, args, orden, signal, registro = null) {
    const rows = []; let total = null;
    while (total === null || rows.length < total) {
      cancelar(signal);
      let q = cliente.rpc(nombre, args, { count: 'exact' });
      if (registro) q = q.eq('meliponario_id', registro);
      for (const campo of orden) q = q.order(campo);
      q = q.range(rows.length, rows.length + 99);
      if (signal) q = q.abortSignal(signal);
      const result = await q; cancelar(signal);
      if (result.error) throw errorLectura(result.error, 'el historial de fichas');
      if (!Array.isArray(result.data) || !Number.isSafeInteger(result.count) || result.count < 0 || result.count > 20000 ||
          total !== null && total !== result.count || result.data.length !== Math.min(100, result.count - rows.length)) throw respuestaInvalida();
      total = result.count; rows.push(...result.data);
    }
    return rows;
  }
  async function fotografias(visita, signal) {
    const rows = normalizarEvidencias(await rpc('listar_evidencias_visita_tecnica', { p_visita_tecnica_id: visita }, 'las fotografías de esta visita', signal), visita);
    if (!rows.length) return { items: [], venceEn: null };
    const venceEn = ahora() + VIGENCIA_EVIDENCIAS * 1000;
    let firmas;
    try { firmas = await cliente.storage.from(BUCKET_EVIDENCIAS).createSignedUrls(rows.map(r => r.ruta), VIGENCIA_EVIDENCIAS); }
    catch { firmas = null; }
    cancelar(signal);
    const items = rows.map(row => {
      const coincidentes = !firmas?.error && Array.isArray(firmas?.data) ? firmas.data.filter(f => f.path === row.ruta) : [];
      const firma = coincidentes.length === 1 && !coincidentes[0].error ? coincidentes[0] : null;
      const url = firma && urlEvidenciaSegura(firma.signedUrl, row.ruta, origenAlmacenamiento);
      return { ...row, url: url || null };
    });
    return { items, venceEn };
  }
  return {
    async consultar({ actor, rol, visita, asignacion, meliponario }, { signal } = {}) {
      if (![visita, asignacion, meliponario].every(validId)) throw respuestaInvalida();
      await autorizar(actor, rol, signal);
      const base = normalizarFichaVisita(await rpc('obtener_formulario_tecnico', { p_visita_tecnica_id: visita }, 'la ficha técnica', signal), { visita, asignacion, meliponario });
      if (rol === 3 && base.ficha.visita.estado === 'borrador' || rol === 4 && base.ficha.asignacion.trabajador_id !== actor) throw respuestaInvalida();
      const [monitoreo, evidencias] = await Promise.allSettled([
        rpc('obtener_monitoreo_visita_tecnica', { p_visita_tecnica_id: visita }, 'el monitoreo de esta visita', signal).then(normalizarMonitoreo),
        fotografias(visita, signal),
      ]);
      cancelar(signal); await autorizar(actor, rol, signal);
      const lectura = value => value.status === 'fulfilled' ? { data: value.value } : { error: value.reason.message };
      return { ...base, monitoreo: lectura(monitoreo), evidencias: lectura(evidencias),
        completa: monitoreo.status === 'fulfilled' && evidencias.status === 'fulfilled' && evidencias.value.items.every(f => f.url) };
    },
    async historial(actor, meliponario, { signal } = {}) {
      if (!validId(meliponario)) throw respuestaInvalida();
      await autorizar(actor, 3, signal);
      const rows = await lista('coord_historial_visitas_tecnicas', { p_meliponario_id: meliponario }, ['fecha_asignacion', 'asignacion_id'], signal);
      const historial = normalizarHistorialVisitas(rows, [], meliponario);
      // La bandeja vigente solo permite enlazar enviadas o revisiones propias, nunca fichas aprobadas.
      const requiereBandeja = historial.some(f => !f.visita_tecnica_id && ['enviada', 'en_revision'].includes(f.estado_formulario));
      let referencias = [], falloReferencias = false;
      if (requiereBandeja) {
        try { referencias = await lista('coord_bandeja_formularios_tecnicos', {}, ['asignacion_id', 'visita_tecnica_id'], signal, meliponario); }
        catch { cancelar(signal); falloReferencias = true; }
      }
      const resultado = normalizarHistorialVisitas(rows, referencias, meliponario);
      const fichasSinReferencia = resultado.some(f => f.estado_formulario && f.estado_formulario !== 'borrador' && !f.visita_tecnica_id);
      cancelar(signal); await autorizar(actor, 3, signal);
      return { visitas: resultado, aviso: falloReferencias
        ? 'No se pudieron comprobar las referencias de las fichas en revisión. Puedes consultar las fechas y estados; actualiza el historial para volver a intentarlo.'
        : fichasSinReferencia ? 'El historial conserva las visitas registradas. Algunas fichas anteriores todavía no están disponibles para abrir.' : '' };
    },
  };
}
