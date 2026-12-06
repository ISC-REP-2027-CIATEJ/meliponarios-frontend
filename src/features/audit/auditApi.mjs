import { autorizarReporte } from '../reports/reportAccess.mjs';
import { errorAuditoria } from './auditErrors.mjs';
import { cancelarLectura, errorLectura } from '../reports/rpcPages.mjs';
import { validId } from '../territory/territoryApi.mjs';
import { argumentosAuditoria, idEvento, normalizarExportacionAuditoria, normalizarPaginaAuditoria,
  TAMANO_PAGINA, validarFiltrosAuditoria } from './auditModel.mjs';

export function crearAuditoriaApi(cliente) {
  const autorizar = actor => autorizarReporte(cliente, actor, 1);
  async function rpc(actor, nombre, args, signal) {
    cancelarLectura(signal);
    await autorizar(actor);
    cancelarLectura(signal);
    let peticion = cliente.rpc(nombre, args, { get: false, head: false });
    if (nombre === 'admin_exportar_bitacora') peticion = peticion.retry(false);
    if (signal) peticion = peticion.abortSignal(signal);
    const respuesta = await peticion;
    cancelarLectura(signal);
    if (respuesta.error) throw errorAuditoria(respuesta.error, nombre, respuesta.status);
    await autorizar(actor);
    cancelarLectura(signal);
    return respuesta.data;
  }
  return { autorizar,
    async consultar(actor, entrada, { antesDeId = null, signal } = {}) {
      const consulta = validarFiltrosAuditoria(entrada);
      const cursor = antesDeId === null ? null : idEvento(antesDeId);
      const data = await rpc(actor, 'admin_consultar_bitacora', {
        ...argumentosAuditoria(consulta), p_limite: TAMANO_PAGINA, p_antes_de_id: cursor,
      }, signal);
      return normalizarPaginaAuditoria(data, consulta, cursor);
    },
    async exportar(actor, entrada, formato, { signal } = {}) {
      if (!['pdf', 'xlsx'].includes(formato)) throw new Error('Elige PDF o Excel.');
      const consulta = validarFiltrosAuditoria(entrada);
      const data = await rpc(actor, 'admin_exportar_bitacora', {
        p_formato: formato, ...argumentosAuditoria(consulta),
      }, signal);
      return normalizarExportacionAuditoria(data, consulta, formato);
    },
    async personas(actor, { signal } = {}) {
      cancelarLectura(signal); await autorizar(actor); cancelarLectura(signal);
      const personas = [], ids = new Set();
      let total = null;
      while (total === null || personas.length < total) {
        let peticion = cliente.from('perfiles').select('id,nombre,apellidos,rol_id,activo', { count: 'exact' })
          .order('id', { ascending: true }).range(personas.length, personas.length + 499);
        if (signal) peticion = peticion.abortSignal(signal);
        const resultado = await peticion;
        cancelarLectura(signal);
        if (resultado.error) throw errorLectura(resultado.error);
        if (!Array.isArray(resultado.data) || !Number.isSafeInteger(resultado.count) || resultado.count < 0 ||
            total !== null && total !== resultado.count || personas.length + resultado.data.length > resultado.count ||
            !resultado.data.length && personas.length < resultado.count)
          throw new Error('La lista de personas cambió o llegó incompleta. Vuelve a cargarla.');
        total = resultado.count;
        for (const perfil of resultado.data) {
          if (!validId(perfil.id) || ids.has(perfil.id)) throw new Error('No se pudo comprobar la lista de personas.');
          ids.add(perfil.id);
          personas.push({ id: perfil.id, nombre: [perfil.nombre, perfil.apellidos].filter(Boolean).join(' ').trim() || 'Nombre no disponible',
            rol: Number(perfil.rol_id), activo: perfil.activo === true });
        }
      }
      await autorizar(actor); cancelarLectura(signal);
      return personas.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    },
  };
}
