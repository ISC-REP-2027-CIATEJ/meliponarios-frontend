import { codigoTotpValido, errorMfa, qrLocal, validarEstadoMfa } from './mfaModel.mjs';

function fallo(code) { return Object.assign(new Error('Operación MFA no confirmada'), { code }); }
function datos(respuesta) {
  if (respuesta?.error) throw respuesta.error;
  if (!respuesta?.data) throw fallo('respuesta_incompleta');
  return respuesta.data;
}

export function crearMfaApi(cliente, locks = globalThis.navigator?.locks) {
  const enCurso = new Map();
  const colas = new Map();
  const verificaciones = new Set();

  async function comprobarActor(actor) {
    const actual = datos(await cliente.auth.getUser()).user;
    if (!actual?.id || (actor && actual.id !== actor)) throw fallo('sesion_cambio');
    return actual;
  }

  async function acceso(actor) {
    // El único RPC admitido por el pre-request del backend antes de AAL2.
    for (let intento = 0; intento < 2; intento++) {
      const usuario = await comprobarActor(actor);
      const inicial = datos(await cliente.auth.getSession()).session;
      if (inicial?.user?.id !== usuario.id || !inicial.access_token) throw fallo('sesion_cambio');
      const estado = datos(await cliente.rpc('kaabmap_mfa_estado'));
      const assurance = datos(await cliente.auth.mfa.getAuthenticatorAssuranceLevel(inicial.access_token));
      const final = datos(await cliente.auth.getSession()).session;
      if (final?.user?.id !== usuario.id) throw fallo('sesion_cambio');
      if (inicial.access_token !== final.access_token) {
        if (!intento) continue;
        throw fallo('sesion_cambio');
      }
      return { usuario, seguridad: validarEstadoMfa(estado, assurance) };
    }
  }

  async function factores(actor) {
    await comprobarActor(actor);
    const resultado = datos(await cliente.auth.mfa.listFactors());
    if (!Array.isArray(resultado.all) || resultado.all.some(f => !f?.id ||
      !['verified', 'unverified'].includes(f.status) || typeof f.factor_type !== 'string')) throw fallo('respuesta_incompleta');
    await comprobarActor(actor);
    return resultado.all.map(f => ({ id: f.id, tipo: f.factor_type, estado: f.status,
      nombre: typeof f.friendly_name === 'string' ? f.friendly_name.slice(0, 100) : '' }));
  }

  async function inspeccionar(actor) {
    const { seguridad } = await acceso(actor);
    const lista = await factores(actor);
    const verificados = lista.filter(f => f.estado === 'verified');
    const totp = verificados.filter(f => f.tipo === 'totp');
    const pendientes = lista.filter(f => f.estado === 'unverified' && f.tipo === 'totp');
    if (seguridad.factorVerificado !== Boolean(verificados.length)) throw fallo('estado_cambio');
    const fase = !seguridad.requiereMfa && verificados.length ? 'activa'
      : totp.length ? 'codigo' : verificados.length ? 'otro_metodo'
        : pendientes.length ? 'pendiente' : 'inicio';
    return { fase, seguridad, factores: totp, pendientes };
  }

  // Una mutación por cuenta; Web Locks coordina pestañas del mismo origen.
  // Consultar dentro del bloqueo impide usar una lista de factores anterior.
  function mutar(actor, operacion, ejecutar) {
    const key = actor + ':' + operacion;
    if (enCurso.has(key)) return enCurso.get(key);
    const anterior = colas.get(actor) ?? Promise.resolve();
    const promesa = anterior.catch(() => {}).then(() => locks?.request
      ? locks.request('kaabmap:mfa:' + actor, ejecutar) : ejecutar())
      .catch(error => { throw new Error(errorMfa(error, operacion)); })
      .finally(() => {
        enCurso.delete(key);
        if (colas.get(actor) === promesa) colas.delete(actor);
      });
    enCurso.set(key, promesa);
    colas.set(actor, promesa);
    return promesa;
  }

  async function vincular(actor) {
    const estado = await inspeccionar(actor);
    if (estado.fase !== 'inicio') return estado;
    let alta;
    try { alta = datos(await cliente.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'KaabMap web' })); }
    catch (error) {
      // Un timeout o nombre duplicado puede significar que el alta sí se guardó.
      const actual = await inspeccionar(actor);
      if (actual.fase !== 'inicio') return actual;
      throw error;
    }
    await comprobarActor(actor);
    if (!alta.id || alta.type !== 'totp' || typeof alta.totp?.secret !== 'string' ||
        !/^[A-Z2-7]{16,256}$/.test(alta.totp.secret)) throw fallo('respuesta_incompleta');
    return { ...estado, fase: 'vinculando', factorId: alta.id,
      secreto: alta.totp.secret, qr: qrLocal(alta.totp.qr_code) };
  }

  return {
    acceso,
    verificando: actor => actor ? verificaciones.has(actor) : verificaciones.size > 0,
    async consultar(actor) {
      try { return await inspeccionar(actor); }
      catch (error) { throw new Error(errorMfa(error)); }
    },
    iniciar(actor) { return mutar(actor, 'vincular', () => vincular(actor)); },
    reiniciar(actor, factorId) {
      return mutar(actor, 'reiniciar', async () => {
        const estado = await inspeccionar(actor);
        if (estado.factores.length || estado.fase === 'otro_metodo' || estado.fase === 'activa') return estado;
        if (!estado.pendientes.some(f => f.id === factorId)) return estado;
        // Solo el TOTP pendiente elegido. Nunca borrar un factor verificado.
        const inmediata = await factores(actor);
        if (inmediata.some(f => f.estado === 'verified') ||
            !inmediata.some(f => f.id === factorId && f.tipo === 'totp' && f.estado === 'unverified')) return inspeccionar(actor);
        const resultado = await cliente.auth.mfa.unenroll({ factorId });
        if (resultado?.error) {
          const actual = await inspeccionar(actor);
          if (actual.pendientes.some(f => f.id === factorId)) throw resultado.error;
        }
        await comprobarActor(actor);
        return vincular(actor);
      });
    },
    verificar(actor, factorId, code) {
      if (!codigoTotpValido(code)) return Promise.reject(new Error('Escribe los seis dígitos del autenticador.'));
      return mutar(actor, 'verificar', async () => {
        verificaciones.add(actor);
        try {
          const lista = await factores(actor);
          if (!lista.some(f => f.id === factorId && f.tipo === 'totp')) throw fallo('estado_cambio');
          const reto = datos(await cliente.auth.mfa.challenge({ factorId }));
          if (!reto.id) throw fallo('respuesta_incompleta');
          await comprobarActor(actor);
          datos(await cliente.auth.mfa.verify({ factorId, challengeId: reto.id, code }));
          await comprobarActor(actor);
          const renovada = datos(await cliente.auth.refreshSession());
          if (renovada.session?.user?.id !== actor) throw fallo('sesion_cambio');
          const actual = await inspeccionar(actor);
          if (actual.seguridad.requiereMfa || !actual.seguridad.factorVerificado || actual.seguridad.aal !== 'aal2') throw fallo('estado_no_verificado');
          return actual;
        } finally { verificaciones.delete(actor); }
      });
    },
  };
}
