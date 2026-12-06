import { validId } from '../territory/territoryApi.mjs';
import { CatalogoEspeciesError, normalizarEspecie, prepararNombresEspecie, respuestaCatalogoInvalida } from './especiesModel.mjs';

const cancelar = signal => { if (signal?.aborted) throw Object.assign(new Error('Consulta cancelada.'), { name: 'AbortError' }); };
function fallo(error, escritura = false) {
  if (error instanceof CatalogoEspeciesError) return error;
  if (error?.code === '42501') return new CatalogoEspeciesError(
    'Tu cuenta ya no tiene permiso para administrar especies. Comprueba tu sesión y su verificación en dos pasos.', 'ACCESO_DENEGADO', true);
  if (['PGRST202', '42883'].includes(error?.code)) return new CatalogoEspeciesError(
    'Esta operación del catálogo no está disponible. Comunícalo al responsable del sistema.', 'CONTRATO_PENDIENTE', true);
  if (error?.code === '23505') return new CatalogoEspeciesError('Ya existe una especie con ese nombre científico.', 'NOMBRE_REPETIDO');
  if (error?.code === '22023') return new CatalogoEspeciesError('Revisa el nombre científico y el nombre común.', 'NOMBRES_INVALIDOS');
  if (error?.code === 'P0002') return new CatalogoEspeciesError('La especie ya no está disponible. Cierra y actualiza el catálogo.', 'REGISTRO_CAMBIO', true);
  return new CatalogoEspeciesError(escritura
    ? 'No se pudo confirmar el guardado. Cierra y actualiza el catálogo para comprobar el resultado antes de volver a guardar.'
    : 'No se pudo consultar el catálogo. Comprueba la conexión y vuelve a intentarlo.',
  escritura ? 'RESULTADO_INCIERTO' : 'LECTURA_FALLIDA', escritura, escritura);
}

export function crearCatalogoEspecies(cliente) {
  const ocupados = new Set();
  async function autorizar(actor, signal) {
    cancelar(signal);
    if (!cliente || !validId(actor)) throw fallo({ code: '42501' });
    try {
      const sesion = await cliente.auth.getUser(); cancelar(signal);
      if (sesion.error || sesion.data?.user?.id !== actor) throw fallo({ code: '42501' });
      const nivel = await cliente.auth.mfa.getAuthenticatorAssuranceLevel(); cancelar(signal);
      if (nivel.error || nivel.data?.currentLevel !== 'aal2' || nivel.data?.nextLevel !== 'aal2') throw fallo({ code: '42501' });
      let query = cliente.from('perfiles').select('id,rol_id,activo').eq('id', actor);
      if (signal) query = query.abortSignal(signal);
      const perfil = await query.maybeSingle(); cancelar(signal);
      if (perfil.error || perfil.data?.id !== actor || perfil.data.activo !== true || Number(perfil.data.rol_id) !== 1) throw fallo({ code: '42501' });
      const final = await cliente.auth.getUser(); cancelar(signal);
      if (final.error || final.data?.user?.id !== actor) throw fallo({ code: '42501' });
    } catch (error) { cancelar(signal); throw fallo(error); }
  }
  async function leer(query, signal) {
    let respuesta;
    try { respuesta = await query; } catch (error) { cancelar(signal); throw fallo(error); }
    cancelar(signal);
    if (respuesta?.error) throw fallo(respuesta.error);
    if (!respuesta || !Object.hasOwn(respuesta, 'data')) throw respuestaCatalogoInvalida();
    return respuesta.data;
  }
  async function vigente(especie, signal) {
    const previa = normalizarEspecie(especie);
    let query = cliente.rpc('admin_listar_especies', {}).eq('id', previa.id);
    if (signal) query = query.abortSignal(signal);
    const row = await leer(query.maybeSingle(), signal);
    if (!row) throw fallo({ code: 'P0002' });
    const actual = normalizarEspecie(row);
    if (Object.keys(previa).some(k => previa[k] !== actual[k])) {
      throw new CatalogoEspeciesError('Esta especie cambió desde que abriste el formulario. Cierra y actualiza el catálogo.', 'REGISTRO_CAMBIO', true);
    }
    return actual;
  }
  async function escribir(nombre, valores, esperaId = false) {
    let respuesta;
    try {
      // Las RPC se envían por POST; no se repite una escritura si se pierde la respuesta.
      respuesta = await cliente.rpc(nombre, valores);
    } catch (error) { throw fallo(error, true); }
    if (respuesta?.error) throw fallo(respuesta.error, true);
    if (!respuesta || !Object.hasOwn(respuesta, 'data') || (esperaId ? !validId(respuesta.data) : respuesta.data !== null)) {
      throw fallo(null, true);
    }
    return respuesta.data;
  }
  async function mutar(actor, operacion) {
    if (ocupados.has(actor)) throw new CatalogoEspeciesError('Ya hay una operación en curso. Espera su resultado.', 'OPERACION_EN_CURSO');
    ocupados.add(actor);
    try { return await operacion(); } finally { ocupados.delete(actor); }
  }
  return {
    async listar(actor, { signal } = {}) {
      await autorizar(actor, signal);
      const resultado = []; let ultimo = null;
      for (;;) {
        let query = cliente.rpc('admin_listar_especies', {}).order('id').limit(100);
        if (ultimo) query = query.gt('id', ultimo);
        if (signal) query = query.abortSignal(signal);
        const data = await leer(query, signal);
        if (!Array.isArray(data) || data.length > 100) throw respuestaCatalogoInvalida();
        if (!data.length) { await autorizar(actor, signal); return resultado; }
        for (const value of data) {
          const row = normalizarEspecie(value);
          if (ultimo && row.id <= ultimo) throw respuestaCatalogoInvalida();
          resultado.push(row); ultimo = row.id;
        }
        if (resultado.length > 50000) throw respuestaCatalogoInvalida();
      }
    },
    guardar(actor, especie, nombres) {
      const valores = prepararNombresEspecie(nombres);
      return mutar(actor, async () => {
        await autorizar(actor);
        if (especie) {
          const actual = await vigente(especie);
          await autorizar(actor);
          return escribir('admin_actualizar_especie', { p_especie_id: actual.id, ...valores });
        }
        return escribir('admin_crear_especie', valores, true);
      });
    },
    cambiarEstado(actor, especie) {
      return mutar(actor, async () => {
        await autorizar(actor);
        const actual = await vigente(especie);
        await autorizar(actor);
        return escribir('admin_cambiar_estado_especie', { p_especie_id: actual.id, p_activo: !actual.activo });
      });
    },
  };
}
