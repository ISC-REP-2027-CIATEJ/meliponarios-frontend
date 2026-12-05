import { validId } from '../territory/territoryApi.mjs';

const firstVisit = 'levantamiento_tecnico';
const listSize = 100;

export function crearFlujoVisitas(client) {
  function id(value) {
    if (!validId(value)) throw new Error('Actualiza la bandeja y vuelve a elegir el registro.');
    return value;
  }

  async function leer(query) {
    const { data, error } = await query;
    if (error) throw new Error(error.message || 'Supabase no pudo completar la consulta.');
    return data;
  }

  async function lista(nombre, clave, parametros = {}) {
    const filas = new Map();
    const campos = clave.split(',');
    let desde = 0;
    for (;;) {
      let consulta = client.rpc(nombre, parametros);
      for (const campo of campos) consulta = consulta.order(campo);
      const page = await leer(consulta.range(desde, desde + listSize - 1));
      if (!Array.isArray(page)) throw new Error('La respuesta de la bandeja está incompleta.');
      if (!page.length) return [...filas.values()];
      const anteriores = filas.size;
      for (const fila of page) {
        const ids = campos.map(campo => fila?.[campo]);
        if (!ids.every(validId)) throw new Error('La respuesta de la bandeja no identifica todos los registros.');
        const key = ids.join(':');
        const anterior = filas.get(key);
        if (anterior && JSON.stringify(anterior) !== JSON.stringify(fila)) {
          throw new Error('El servidor mostró datos contradictorios para un mismo registro. Actualiza la bandeja.');
        }
        if (!anterior) filas.set(key, fila);
      }
      if (filas.size === anteriores) throw new Error('El servidor repitió una página. Actualiza la bandeja.');
      desde += page.length;
    }
  }

  async function guardar(nombre, args) {
    const result = await leer(client.rpc(nombre, args));
    if (!validId(result)) throw new Error('El servidor no confirmó el resultado.');
    return result;
  }

  return {
    agenda: () => lista('coord_agenda_visitas_tecnicas', 'meliponario_id'),
    historial: () => lista('coord_consultar_visitas_tecnicas', 'asignacion_id'),
    miembros: () => lista('coord_mis_grupos_trabajadores', 'grupo_id,usuario_id'),
    async candidatos(registro) {
      const [elegibles, miembros] = await Promise.all([
        lista('coord_trabajadores_para_visita', 'usuario_id', { p_meliponario_id: id(registro) }),
        lista('coord_mis_grupos_trabajadores', 'grupo_id,usuario_id'),
      ]);
      const propios = new Set(miembros.map(p => p.usuario_id));
      return elegibles.filter(p => p.activo !== false && propios.has(p.usuario_id));
    },
    pendientes: () => lista('coord_meliponarios_pendientes_visita', 'meliponario_id'),
    revisiones: () => lista('coord_bandeja_formularios_tecnicos', 'visita_tecnica_id'),
    visitasPropias: () => lista('mis_visitas_tecnicas_trabajador_detalle', 'asignacion_id'),
    async trabajadores(registro, equipo) {
      const filas = await lista('coord_trabajadores_grupo_visita', 'usuario_id', {
        p_meliponario_id: id(registro), p_grupo_id: id(equipo),
      });
      return filas.filter(persona => persona.activo !== false);
    },
    asignar(registro, equipo, trabajador, motivo, tipo = firstVisit) {
      if (!['levantamiento_tecnico', 'seguimiento', 'correccion_datos'].includes(tipo)) throw new Error('Selecciona un tipo de visita válido.');
      if (typeof motivo !== 'string' || Array.from(motivo.trim()).length < 10 || Array.from(motivo.trim()).length > 1000) throw new Error('Escribe un motivo de entre 10 y 1000 caracteres.');
      return guardar('coord_asignar_visita_grupo', {
        p_meliponario_id: id(registro), p_grupo_id: id(equipo), p_trabajador_id: id(trabajador),
        p_tipo_visita: tipo, p_motivo: motivo.trim(),
      });
    },
    async detalle(visita) {
      const args = { p_visita_tecnica_id: id(visita) };
      const [ficha, respuestas] = await Promise.all([
        leer(client.rpc('obtener_formulario_tecnico', args)),
        leer(client.rpc('obtener_respuestas_tecnicas', args)),
      ]);
      if (!tieneContenido(ficha) || !tieneContenido(respuestas)) {
        throw new Error('Aún no se pudo leer la ficha con sus respuestas. Actualiza antes de revisarla.');
      }
      return { ficha, respuestas };
    },
    tomar: visita => guardar('coord_tomar_formulario_tecnico', { p_visita_tecnica_id: id(visita) }),
    resolver(visita, decision, comentario) {
      if (!['aprobar', 'solicitar_correccion'].includes(decision)) throw new Error('Decisión desconocida.');
      if (typeof comentario !== 'string' || Array.from(comentario.trim()).length < 10 || Array.from(comentario.trim()).length > 2000) throw new Error('Escribe un comentario de revisión de entre 10 y 2000 caracteres.');
      return guardar('coord_resolver_formulario_tecnico', {
        p_visita_tecnica_id: id(visita), p_decision: decision, p_comentario: comentario.trim() || null,
      });
    },
  };
}

export function tieneContenido(valor) {
  if (valor === null || valor === undefined) return false;
  if (typeof valor === 'string') return Boolean(valor.trim());
  if (typeof valor === 'object') return Object.values(valor).some(tieneContenido);
  return true;
}
