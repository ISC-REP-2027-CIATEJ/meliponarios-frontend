import { cancelarLectura } from '../reports/rpcPages.mjs';
import { validId } from '../territory/territoryApi.mjs';
import { CAMPOS_PERFIL, datosPerfil, normalizarPerfil, PERFIL_BUCKET, prepararAvatar, rutaAvatarPropia } from './profileModel.mjs';

function errorPerfil(error, escritura = false) {
  const codigo = /^[A-Z0-9]{1,20}$/.test(error?.code || '') ? error.code : '';
  let mensaje = codigo === '42501' ? 'El servidor no autorizó la operación sobre tu perfil.'
    : codigo === '23514' || codigo === '22023' ? 'El servidor rechazó los datos o la fotografía. Revisa el formato seleccionado.'
      : escritura ? 'No se pudo confirmar el guardado. Vuelve a consultar tu perfil antes de repetirlo.'
        : 'No se pudo consultar tu perfil. Vuelve a intentar.';
  if (codigo) mensaje += ' Código: ' + codigo + '.';
  return Object.assign(new Error(mensaje), { code: codigo || 'PROFILE_UNCONFIRMED',
    incierto: escritura && !['42501', '23514', '22023'].includes(codigo) });
}
export function crearPerfilApi(cliente, locks = globalThis.navigator?.locks) {
  const enCurso = new Map();
  async function identidad(actor) {
    if (!cliente || !validId(actor)) throw new Error('Inicia sesión para consultar tu perfil.');
    const actual = await cliente.auth.getUser();
    if (actual.error || actual.data?.user?.id !== actor) throw new Error('La sesión cambió. Vuelve a iniciar sesión.');
  }
  async function autorizar(actor, signal) {
    cancelarLectura(signal); await identidad(actor); cancelarLectura(signal);
    const { data, error } = await cliente.rpc('kaabmap_mfa_estado');
    cancelarLectura(signal);
    if (error) throw errorPerfil(error);
    if (!data || ![1, 2, 3, 4, 5].includes(Number(data.rolId)) ||
        !['aal1', 'aal2'].includes(data.aal) ||
        ['obligatorio', 'factorVerificado', 'requiereVerificacion'].some(campo => typeof data[campo] !== 'boolean') ||
        data.obligatorio !== (Number(data.rolId) === 1))
      throw new Error('No se pudo comprobar el acceso de tu cuenta.');
    const requiere = (data.obligatorio || data.factorVerificado) && data.aal !== 'aal2';
    if (data.requiereVerificacion !== requiere) throw new Error('No se pudo confirmar la seguridad de la sesión.');
    if (requiere) throw new Error('Completa la verificación de dos pasos para abrir tu perfil.');
    return Number(data.rolId);
  }
  async function leer(actor, signal) {
    cancelarLectura(signal);
    let peticion = cliente.from('perfiles').select(CAMPOS_PERFIL).eq('id', actor).maybeSingle();
    if (signal) peticion = peticion.abortSignal(signal);
    const { data, error } = await peticion;
    cancelarLectura(signal);
    if (error) throw errorPerfil(error);
    return normalizarPerfil(data, actor);
  }
  async function consultar(actor, { signal } = {}) {
    const rol = await autorizar(actor, signal);
    const perfil = await leer(actor, signal);
    await identidad(actor); cancelarLectura(signal);
    if (perfil.rolId !== rol) throw new Error('El rol de la cuenta cambió. Actualiza tu sesión.');
    return perfil;
  }
  function mutar(actor, ejecutar) {
    if (enCurso.has(actor)) return enCurso.get(actor);
    const promesa = Promise.resolve().then(() => locks?.request
      ? locks.request('kaabmap:perfil:' + actor, ejecutar) : ejecutar())
      .finally(() => enCurso.delete(actor));
    enCurso.set(actor, promesa); return promesa;
  }
  return { consultar,
    guardarDatos(actor, entrada) {
      const cambios = datosPerfil(entrada);
      return mutar(actor, async () => {
        await autorizar(actor);
        let respuesta;
        try {
          // Solo columnas personales y solo la fila del actor autenticado.
          respuesta = await cliente.from('perfiles').update(cambios).eq('id', actor).select(CAMPOS_PERFIL).single().retry(false);
        } catch (error) { throw errorPerfil(error, true); }
        if (respuesta.error) throw errorPerfil(respuesta.error, true);
        let perfil;
        try { perfil = normalizarPerfil(respuesta.data, actor); }
        catch { throw errorPerfil(null, true); }
        await identidad(actor);
        return perfil;
      });
    },
    subirFoto(actor, archivo) {
      return mutar(actor, async () => {
        const preparada = await prepararAvatar(archivo);
        await autorizar(actor);
        const ruta = 'perfiles/' + actor + '/avatar.' + preparada.ext;
        let subida;
        try {
          subida = await cliente.storage.from(PERFIL_BUCKET).upload(ruta, preparada.archivo, {
            contentType: preparada.mime, upsert: true, cacheControl: '0',
          });
        } catch (error) { throw errorPerfil(error, true); }
        if (subida.error) throw errorPerfil(subida.error, true);
        await identidad(actor);
        let asociada;
        try {
          asociada = await cliente.rpc('actualizar_mi_foto_perfil', { p_ruta_storage: ruta },
            { get: false, head: false }).retry(false);
        } catch (error) { throw errorPerfil(error, true); }
        if (asociada.error || asociada.data !== ruta) throw errorPerfil(asociada.error, true);
        try { return await consultar(actor); }
        catch { throw errorPerfil(null, true); }
      });
    },
    quitarFoto(actor) {
      return mutar(actor, async () => {
        await autorizar(actor);
        let resultado;
        try {
          resultado = await cliente.rpc('quitar_mi_foto_perfil', {}, { get: false, head: false }).retry(false);
        } catch (error) { throw errorPerfil(error, true); }
        if (resultado.error) throw errorPerfil(resultado.error, true);
        let perfil;
        try { perfil = await consultar(actor); }
        catch { throw errorPerfil(null, true); }
        if (perfil.foto !== null) throw errorPerfil(null, true);
        // La RPC desvincula la foto. No borrar un objeto que otra pestaña pueda estar usando.
        return perfil;
      });
    },
    async imagen(actor, ruta, { signal } = {}) {
      if (!rutaAvatarPropia(actor, ruta)) throw new Error('La fotografía no corresponde a esta cuenta.');
      await autorizar(actor, signal);
      const resultado = await cliente.storage.from(PERFIL_BUCKET).download(ruta,
        { cacheNonce: String(Date.now()) }, { cache: 'no-store', signal });
      cancelarLectura(signal);
      if (resultado.error || !(resultado.data instanceof Blob)) throw errorPerfil(resultado.error);
      await prepararAvatar(resultado.data);
      await identidad(actor); cancelarLectura(signal);
      return resultado.data;
    },
  };
}
