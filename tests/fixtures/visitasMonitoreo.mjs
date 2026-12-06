// EJEMPLO_LOCAL_VISITAS_20261201. Solo pruebas y demostración local; nunca importar desde src.
export const idVisitaEjemplo = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
export const coordinadorEjemplo = idVisitaEjemplo(3), trabajadorEjemplo = idVisitaEjemplo(4), meliponarioEjemplo = idVisitaEjemplo(10);
export function fichaEjemplo(numero = 1) {
  const visita = idVisitaEjemplo(100 + numero), asignacion = idVisitaEjemplo(200 + numero);
  return {
    visita: { id: visita, asignacion_id: asignacion, estado: numero === 1 ? 'aprobada' : 'enviada', fecha_visita: `2026-11-${numero === 1 ? '20' : '28'}`,
      fecha_envio: '2026-11-28T17:30:00Z', fecha_aprobacion: numero === 1 ? '2026-11-29T17:30:00Z' : null,
      revisor_id: numero === 1 ? coordinadorEjemplo : null, material_techo: 'madera', material_piso: 'tierra', observaciones_generales: 'Observación de ejemplo local.' },
    asignacion: { id: asignacion, meliponario_id: meliponarioEjemplo, trabajador_id: trabajadorEjemplo, coordinador_id: coordinadorEjemplo, estado: numero === 1 ? 'completada' : 'asignada' },
    especies: [{ especie_id: idVisitaEjemplo(500), nombre_comun: 'Xunáan kaab', nombre_cientifico: 'Melipona beecheii', cantidad_cajas: numero === 1 ? 4 : 5, cantidad_jobones: 2 }],
    alimentacion: [{ tipo: 'energetica', opcion: 'miel', detalle_otro: null }],
    respuestas: [{ pregunta: 'material_techo', opcion: 'madera', respuesta_otro: null }, { pregunta: 'material_techo', opcion: 'otro', respuesta_otro: 'Palma en el área de trabajo.' }],
    revisiones: numero === 1 ? [{ decision: 'aprobar', comentario: 'Datos y evidencia revisados.', fecha_revision: '2026-11-29T17:30:00Z', revisor_nombre: 'Coordinación de ejemplo local' }] : [],
  };
}
export function monitoreoEjemplo(numero = 1) {
  return { condicion_observada: numero === 1 ? 'Colonias con actividad de entrada y salida. Cajas protegidas de lluvia directa.' : 'Se mantiene la actividad de las colonias y se revisaron las cajas del primer levantamiento.',
    plagas_problemas: 'Se observó presencia de hormigas en una base; requiere seguimiento.',
    actividades_realizadas: numero === 1 ? 'Revisión visual del meliponario y conteo de cajas y jobones.' : 'Limpieza de las bases y revisión de las medidas preventivas indicadas.',
    observaciones: 'Este texto pertenece únicamente a la demostración local.', recomendaciones: 'Mantener vigilancia de las bases y registrar cambios en la próxima visita.',
    capturado_por: trabajadorEjemplo, creado_en: '2026-11-28T17:00:00Z', actualizado_en: '2026-11-28T17:20:00Z' };
}
export function filaEjemplo(numero = 1) {
  const f = fichaEjemplo(numero);
  return { visita_tecnica_id: f.visita.id, asignacion_id: f.asignacion.id, meliponario_id: meliponarioEjemplo,
    nombre_meliponario: 'Meliponario de ejemplo local', trabajador_nombre: 'Trabajo de campo de ejemplo', estado: f.visita.estado,
    tipo_visita: numero === 1 ? 'levantamiento_tecnico' : 'seguimiento' };
}
export function fotosEjemplo(numero = 1, cantidad = 2) {
  const visita = fichaEjemplo(numero).visita.id;
  return Array.from({ length: cantidad }, (_, i) => { const id = idVisitaEjemplo(numero * 1000 + i + 1); return {
    id, visita_tecnica_id: visita, posicion: i + 1, ruta_storage: `visitas/${visita}/${id}.png`, tipo_mime: 'image/png',
    cargada_por: trabajadorEjemplo, fecha_creacion: '2026-11-28T17:10:00Z',
  }; });
}
export function historialEjemplo() {
  return [1, 2].map(numero => { const f = fichaEjemplo(numero); return {
    asignacion_id: f.asignacion.id, tipo_visita: numero === 1 ? 'levantamiento_tecnico' : 'seguimiento', motivo_asignacion: numero === 1 ? 'Levantamiento técnico inicial de ejemplo.' : 'Revisar la condición de las cajas y las bases.',
    trabajador_nombre: 'Trabajo de campo de ejemplo', fecha_asignacion: numero === 1 ? '2026-11-18T15:00:00Z' : '2026-11-27T15:00:00Z',
    estado_asignacion: f.asignacion.estado, estado_formulario: f.visita.estado, fecha_envio: f.visita.fecha_envio, fecha_aprobacion: f.visita.fecha_aprobacion,
  }; });
}

export function clienteVisitasEjemplo({ origen = 'https://almacenamiento.kaabmap.test', rol = 3 } = {}) {
  const llamadas = [], estado = { actor: rol === 3 ? coordinadorEjemplo : trabajadorEjemplo, rol, activo: true,
    sinFotos: false, sinMonitoreo: false, falloFotos: false, falloMonitoreo: false, firmaAjena: false, resolver: null, datosRpcs: {} };
  function consulta(nombre, args = {}, opciones = {}) {
    const filtros = {}, orden = []; let desde = 0, hasta = 99, signal, rango = false;
    const q = {
      eq(k, v) { filtros[k] = v; return q; }, order(k) { orden.push(k); return q; },
      range(a, b) { desde = a; hasta = b; rango = true; return q; }, abortSignal(s) { signal = s; return q; },
      async then(resolve, reject) {
        try {
          if (signal?.aborted) throw Object.assign(new Error('Cancelado'), { name: 'AbortError' });
          llamadas.push({ nombre, args, filtros: { ...filtros }, desde, hasta, opciones });
          let data, error = null;
          const numero = args.p_visita_tecnica_id ? Number(args.p_visita_tecnica_id.slice(-12)) - 100 : 1;
          if (estado.resolver) { const custom = await estado.resolver(nombre, args); if (custom !== undefined) return resolve(custom); }
          if (Object.hasOwn(estado.datosRpcs, nombre)) data = estado.datosRpcs[nombre];
          else if (nombre === 'obtener_formulario_tecnico') data = fichaEjemplo(numero);
          else if (nombre === 'obtener_monitoreo_visita_tecnica') { data = estado.sinMonitoreo ? null : monitoreoEjemplo(numero); if (estado.falloMonitoreo) error = { code: '42501' }; }
          else if (nombre === 'listar_evidencias_visita_tecnica') { data = estado.sinFotos ? [] : fotosEjemplo(numero); if (estado.falloFotos) error = { code: '42501' }; }
          else if (nombre === 'coord_historial_visitas_tecnicas') data = historialEjemplo();
          else if (nombre === 'coord_bandeja_formularios_tecnicos') data = [filaEjemplo(1), filaEjemplo(2)].filter(f => ['enviada', 'en_revision'].includes(f.estado));
          else throw new Error('RPC inesperada en ejemplo local: ' + nombre);
          if (Array.isArray(data) && (rango || Object.hasOwn(opciones, 'count'))) {
            for (const [k, v] of Object.entries(filtros)) data = data.filter(r => r[k] === v);
            return resolve({ data: data.slice(desde, hasta + 1), error, count: data.length });
          }
          return resolve({ data, error });
        } catch (error) { return reject(error); }
      },
    };
    return q;
  }
  return { estado, llamadas, cliente: {
    auth: { async getUser() { return { data: { user: { id: estado.actor } }, error: null }; } },
    from(tabla) {
      if (tabla !== 'perfiles') throw new Error('La demostración no tiene acceso a tablas privadas.');
      const q = { select() { return q; }, eq() { return q; }, abortSignal() { return q; }, async maybeSingle() { return { data: { id: estado.actor, rol_id: estado.rol, activo: estado.activo }, error: null }; } };
      return q;
    },
    rpc: consulta,
    storage: { from(bucket) { if (bucket !== 'kaabmap-evidencias-visitas') throw new Error('Bucket inesperado'); return {
      async createSignedUrls(paths, segundos) { llamadas.push({ nombre: 'firmar', paths, segundos }); return { data: paths.map(path => ({ path,
        signedUrl: (estado.firmaAjena ? 'https://ajeno.kaabmap.test' : origen) + '/storage/v1/object/sign/' + bucket + '/' + path + '?token=EJEMPLO-LOCAL-SIN-VALIDEZ', error: null })), error: null }; },
    }; } },
  } };
}
