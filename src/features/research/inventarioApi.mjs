import { validId } from '../territory/territoryApi.mjs';
import { autorizarReporte } from '../reports/reportAccess.mjs';
import { cancelarLectura, errorLectura } from '../reports/rpcPages.mjs';
import { normalizarInventario } from './inventarioModel.mjs';

const incompleta = () => new Error('El inventario está incompleto o cambió su corte de consulta. Actualiza antes de exportar.');
export function crearInventarioApi(cliente, ahora = () => Date.now()) {
  const autorizar = (actor, rol) => autorizarReporte(cliente, actor, rol);
  function vigente(datos) {
    if (!validId(datos?.snapshotId) || !Number.isFinite(Date.parse(datos.expiraEn)) || Date.parse(datos.expiraEn) <= ahora()) throw new Error('Esta consulta expiró. Actualiza el inventario antes de generar otro reporte.');
  }
  return { autorizar, vigente,
    async consultar(actor, rol, { signal } = {}) {
      if (![1, 2].includes(rol)) throw new Error('El inventario requiere una cuenta de investigación o administración.');
      cancelarLectura(signal); await autorizar(actor, rol);
      const registros = [], ids = new Set();
      const filtros = { fechaInicio: null, fechaFin: null, zonaId: null, municipioId: null, localidadId: null, especieId: null };
      let snapshotId = null, expiraEn = null, fechaConsulta = null, total = null, offset = 0;
      for (;;) {
        cancelarLectura(signal);
        let query = cliente.rpc('investigador_inventario_territorial_snapshot', {
          p_fecha_inicio: null, p_fecha_fin: null, p_zona_id: null, p_municipio_id: null, p_localidad_id: null, p_especie_id: null,
          p_limite: 250, p_snapshot_id: snapshotId, p_offset: offset,
        });
        if (signal) query = query.abortSignal(signal);
        const respuesta = await query; cancelarLectura(signal);
        if (respuesta.error) throw errorLectura(respuesta.error);
        const data = respuesta.data, p = data?.paginacion;
        if (!data || data.modo !== 'real' || !validId(data.snapshotId) || !Array.isArray(data.registros) ||
            !Number.isFinite(Date.parse(data.fechaConsulta)) || !Number.isFinite(Date.parse(data.expiraEn)) ||
            !p || !Number.isSafeInteger(p.totalRegistros) || p.totalRegistros < 0 || p.limite !== 250 || p.offset !== offset ||
            typeof p.hayMas !== 'boolean' || !data.filtros || Object.entries(filtros).some(([k, valor]) => !Object.hasOwn(data.filtros, k) || data.filtros[k] !== valor) ||
            data.indicadores?.totalMeliponarios !== p.totalRegistros) throw incompleta();
        if (snapshotId && (data.snapshotId !== snapshotId || data.expiraEn !== expiraEn || data.fechaConsulta !== fechaConsulta || total !== p.totalRegistros)) throw incompleta();
        snapshotId = data.snapshotId; expiraEn = data.expiraEn; fechaConsulta = data.fechaConsulta; total = p.totalRegistros;
        vigente({ snapshotId, expiraEn });
        const esperados = Math.min(250, total - offset);
        if (esperados < 0 || data.registros.length !== esperados || p.hayMas !== (offset + esperados < total) ||
            p.siguienteOffset !== (p.hayMas ? offset + esperados : null)) throw incompleta();
        for (const r of data.registros) {
          if (!validId(r.id) || ids.has(r.id) || !validId(r.municipioId) || !validId(r.localidadId) ||
              !Array.isArray(r.zonas) || r.zonas.some(z => !validId(z.id)) || !Array.isArray(r.inventario) || r.inventario.some(e => !validId(e.especieId) || !Object.hasOwn(e, 'cajas') || !Object.hasOwn(e, 'jobones')) ||
              typeof r.inventarioVerificado !== 'boolean') throw incompleta();
          ids.add(r.id); registros.push({ ...r, inventario: r.inventario.map(e => e.nombreComun === null ? { ...e, nombreComun: e.nombreCientifico } : e) });
        }
        if (!p.hayMas) break;
        offset = p.siguienteOffset;
      }
      const datos = { ...normalizarInventario({ modo: 'real', registros, fechaConsulta }), actor, rol, snapshotId, expiraEn };
      cancelarLectura(signal); await autorizar(actor, rol); vigente(datos);
      return datos;
    },
    async autorizarExportacion(reporte) {
      if (![1, 2].includes(reporte?.rol)) throw new Error('No se pudo validar la cuenta del inventario.');
      vigente(reporte); await autorizar(reporte.actor, reporte.rol); vigente(reporte);
    },
  };
}
