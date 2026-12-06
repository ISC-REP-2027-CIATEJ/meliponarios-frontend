import { accionesEquipo } from './workTeamActions.mjs';
import { coberturaVigente, periodoVigente, periodosSinDuplicados } from './workTeamModel.mjs';

const camposGrupo = 'id,zona_id,coordinador_id,nombre,descripcion,activo';
const camposPersona = 'id,nombre,apellidos,rol_id,activo';
const paginaRpc = 150;
const conflicto = mensaje => Object.assign(new Error(mensaje), { code: 'STALE_STATE' });

export function crearApiEquipos({ client, authorize, rpc, readRows, failure, validId, acciones = accionesEquipo }) {
  function comprobarIds(...ids) {
    if (!ids.every(validId)) throw new Error('Vuelve a seleccionar el equipo, la zona o la persona.');
  }

  async function grupoActual(userId, grupoId, roles) {
    const rol = await authorize(userId, roles);
    comprobarIds(grupoId);
    let consulta = client.from('grupos_trabajo').select(camposGrupo).eq('id', grupoId);
    if (rol === 3) consulta = consulta.eq('coordinador_id', userId);
    const { data, error } = await consulta.maybeSingle();
    if (error) throw failure(error);
    if (!data) throw new Error('Este equipo ya no está disponible para tu cuenta.');
    return { rol, grupo: data };
  }

  async function filasRpc(nombre, filtros, orden) {
    const filas = [];
    for (;;) {
      let consulta = client.rpc(nombre, {});
      for (const [campo, valor] of Object.entries(filtros)) consulta = consulta.eq(campo, valor);
      for (const campo of orden) consulta = consulta.order(campo);
      const { data, error } = await consulta.range(filas.length, filas.length + paginaRpc - 1);
      if (error) throw failure(error);
      if (!Array.isArray(data)) throw new Error('El servidor no devolvió la lista esperada.');
      if (!data.length) return filas;
      if (filas.length && orden.every(campo => data.at(-1)[campo] === filas.at(-1)[campo])) {
        throw new Error('No se pudo completar la lista. Actualiza antes de continuar.');
      }
      filas.push(...data);
    }
  }

  async function membresias(grupoId, trabajadorId) {
    const filtros = { grupo_id: grupoId };
    if (trabajadorId) filtros.trabajador_id = trabajadorId;
    const filas = await readRows('grupos_trabajo_miembros', 'id,trabajador_id,fecha_inicio,fecha_fin', 'id', filtros);
    return filas;
  }

  async function coberturaAdministrativa(filtros = {}) {
    const filas = await readRows('asignaciones_zona', 'id,usuario_id,zona_id,fecha_inicio,fecha_fin', 'id', filtros);
    if (filas.some(fila => !validId(fila.usuario_id) || !validId(fila.zona_id)
      || !Number.isFinite(Date.parse(fila.fecha_inicio)) || (fila.fecha_fin && !Number.isFinite(Date.parse(fila.fecha_fin))))) {
      throw new Error('La consulta de cobertura territorial está incompleta.');
    }
    const ahora = Date.now();
    return periodosSinDuplicados(filas.map(fila => ({ ...fila, vigente: periodoVigente(fila, ahora) })));
  }

  async function coberturaCoord(zonaId) {
    const filas = await filasRpc('coord_listar_personal_zona', { zona_id: zonaId }, ['usuario_id', 'asignacion_id']);
    const ahora = Date.now();
    return filas.filter(fila => fila.vigente !== false && (fila.fecha_inicio
      ? periodoVigente(fila, ahora) : !fila.fecha_fin || ahora < Date.parse(fila.fecha_fin)));
  }

  return {
    async directorio(userId) {
      const rol = await authorize(userId, [1, 3]);
      const esAdmin = rol === 1;
      const [grupos, zonas, coordinadores, trabajadores, cobertura] = await Promise.all([
        readRows('grupos_trabajo', camposGrupo, 'id', esAdmin ? {} : { coordinador_id: userId }),
        readRows('zonas', 'id,nombre,codigo,activo', 'id'),
        esAdmin ? readRows('perfiles', camposPersona, 'id', { rol_id: 3 }) : [],
        esAdmin ? readRows('perfiles', camposPersona, 'id', { rol_id: 4 }) : [],
        esAdmin ? coberturaAdministrativa().catch(() => null) : null,
      ]);
      return { rol, grupos, zonas, coordinadores, trabajadores, cobertura };
    },

    async integrantes(userId, grupoId) {
      const { rol, grupo } = await grupoActual(userId, grupoId, [1, 3]);
      if (rol === 1) {
        const ahora = Date.now();
        const vigentes = (await membresias(grupo.id)).filter(fila => periodoVigente(fila, ahora));
        if (vigentes.length !== new Set(vigentes.map(fila => fila.trabajador_id)).size) {
          throw conflicto('Hay membresías vigentes duplicadas para una persona en este equipo. Comprueba el historial antes de cambiar integrantes.');
        }
        return vigentes.map(fila => ({ usuario_id: fila.trabajador_id, fecha_inicio: fila.fecha_inicio, fecha_fin: fila.fecha_fin }));
      }
      const [miembros, asignados] = await Promise.all([
        filasRpc('coord_mis_grupos_trabajadores', { grupo_id: grupo.id }, ['usuario_id','fecha_inicio']),
        coberturaCoord(grupo.zona_id).catch(() => null),
      ]);
      const ids = asignados && new Set(asignados.map(persona => persona.usuario_id));
      if (miembros.length !== new Set(miembros.map(persona => persona.usuario_id)).size) {
        throw conflicto('La consulta devolvió integrantes duplicados para el mismo equipo. Actualiza antes de cambiar la cobertura.');
      }
      return miembros.map(persona => ({ ...persona, enZona: ids === null ? null : ids.has(persona.usuario_id) }));
    },

    async historial(userId, grupoId, pagina = 0) {
      await grupoActual(userId, grupoId, [1, 3]);
      const limite = 8;
      const desde = pagina * limite;
      const { data, error } = await client.rpc('historial_grupo_trabajo', { p_grupo_id: grupoId })
        .order('fecha_evento', { ascending: true, nullsFirst: false }).order('evento_id')
        .range(desde, desde + limite);
      if (error) throw failure(error);
      if (!Array.isArray(data)) throw new Error('No se pudo comprobar el historial.');
      return { filas: data.slice(0, limite), siguiente: data.length > limite };
    },

    async guardarGrupo(userId, original, valores) {
      await authorize(userId, [1]);
      const accion = original ? acciones.editar : acciones.crear;
      if (!accion) throw new Error('Falta confirmar la acción de equipos indicada en la guía de instalación.');
      comprobarIds(valores.zonaId, valores.coordinadorId);
      const longitud = Array.from(valores.nombre.trim()).length;
      if (longitud < 3 || longitud > 120) throw new Error('Escribe un nombre de equipo de 3 a 120 caracteres.');
      if (original) {
        const { grupo } = await grupoActual(userId, original.id, [1]);
        if (['nombre','descripcion','zona_id','coordinador_id','activo'].some(campo => grupo[campo] !== original[campo])) {
          throw conflicto('El equipo cambió. Actualiza sus datos antes de editar.');
        }
        if (valores.zonaId !== grupo.zona_id) throw new Error('La edición administrativa conserva la zona original del equipo.');
      }
      const [zonas, coordinadores, cobertura] = await Promise.all([
        original ? [] : readRows('zonas', 'id,activo', 'id', { id: valores.zonaId }),
        readRows('perfiles', camposPersona, 'id', { id: valores.coordinadorId, rol_id: 3 }),
        coberturaAdministrativa({ usuario_id: valores.coordinadorId, zona_id: valores.zonaId }).catch(() => null),
      ]);
      if (!original && !zonas.some(zona => zona.activo === true)) throw conflicto('La zona ya no está activa.');
      if (!coordinadores.some(persona => persona.activo === true)) throw conflicto('El coordinador seleccionado ya no está activo.');
      if (coberturaVigente(cobertura, valores.coordinadorId, valores.zonaId) === false) {
        throw conflicto('El coordinador necesita una asignación territorial vigente en la zona de este equipo.');
      }
      return rpc('admin_gestionar_grupo_trabajo', {
        p_accion: accion, p_grupo_id: original?.id ?? null, p_zona_id: valores.zonaId,
        p_coordinador_id: valores.coordinadorId, p_nombre: valores.nombre.trim(),
        p_descripcion: valores.descripcion.trim() || null,
      }, true);
    },

    async cambiarMiembro(userId, grupoId, trabajadorId, agregar) {
      comprobarIds(grupoId, trabajadorId);
      if (typeof agregar !== 'boolean') throw new Error('Selecciona la acción del integrante.');
      const { grupo } = await grupoActual(userId, grupoId, [1]);
      if (!grupo.activo) throw conflicto('El equipo está inactivo.');
      const abiertas = (await membresias(grupo.id, trabajadorId)).filter(fila => fila.fecha_fin == null);
      if (abiertas.length > 1) throw conflicto('Hay más de una membresía abierta para esta persona y equipo.');
      if (Boolean(abiertas.length) === agregar) {
        throw conflicto(agregar ? 'Esta persona ya pertenece al equipo.' : 'La membresía ya finalizó.');
      }
      if (agregar) {
        const perfiles = await readRows('perfiles', camposPersona, 'id', { id: trabajadorId, rol_id: 4 });
        if (!perfiles.some(persona => persona.activo === true)) throw conflicto('El trabajador seleccionado ya no está activo.');
      }
      return rpc('gestionar_miembro_grupo_trabajo', {
        p_grupo_id: grupo.id, p_trabajador_id: trabajadorId, p_agregar: agregar,
      }, true);
    },

    async asignarPersonal(userId, grupoId, zonaId, trabajadorId, asignar) {
      comprobarIds(grupoId, zonaId, trabajadorId);
      if (typeof asignar !== 'boolean') throw new Error('Selecciona la acción territorial.');
      const { grupo } = await grupoActual(userId, grupoId, [3]);
      if (!grupo.activo || grupo.zona_id !== zonaId) throw conflicto('Cambió la zona o el estado del equipo. Actualiza la lista.');
      const [miembros, cobertura] = await Promise.all([
        filasRpc('coord_mis_grupos_trabajadores', { grupo_id: grupo.id, usuario_id: trabajadorId }, ['fecha_inicio']),
        coberturaCoord(grupo.zona_id),
      ]);
      if (!miembros.length) throw conflicto('Este trabajador ya no pertenece a tu equipo.');
      if (miembros.length > 1) throw conflicto('La membresía del trabajador aparece duplicada. Actualiza antes de continuar.');
      if (asignar && miembros[0].activo === false) throw conflicto('El trabajador seleccionado ya no está activo.');
      if (cobertura.some(persona => persona.usuario_id === trabajadorId) === asignar) {
        throw conflicto(asignar ? 'El trabajador ya tiene cobertura vigente en esta zona.' : 'La cobertura en esta zona ya finalizó.');
      }
      return rpc('gestionar_asignacion_personal_zona', {
        p_usuario_id: trabajadorId, p_zona_id: grupo.zona_id, p_asignado: asignar,
      }, true);
    },

    async sincronizarZona(userId, grupoId, zonaId) {
      comprobarIds(grupoId, zonaId);
      const { grupo } = await grupoActual(userId, grupoId, [3]);
      if (!grupo.activo || grupo.zona_id !== zonaId) throw conflicto('Cambió la zona o el estado del equipo. Actualiza la lista.');
      return rpc('asignar_grupo_trabajo_zona', { p_grupo_id: grupo.id }, true,
        value => [value?.asignaciones_creadas, value?.asignaciones_ya_vigentes]
          .every(total => Number.isSafeInteger(total) && total >= 0));
    },
  };
}
