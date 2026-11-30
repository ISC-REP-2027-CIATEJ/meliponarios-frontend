// Datos sintéticos para pruebas de la ampliación; no se importan en producción.
import { id, calendario, asignacion, estadoAcceso } from './reportesBackend.mjs';
export function simularActividad(rol = 4) {
  const actor = id(1), zonas = [{ id: id(7002), nombre: 'Valladolid' }, { id: id(7004), nombre: 'Mérida' }];
  const cal = Array.from({ length: 12 }, (_, i) => calendario(100 + i, { fecha_programada: '2026-11-' + String(i + 10).padStart(2, '0'), trabajador_nombre: i % 2 ? 'Ana Pérez' : 'Luis Martín' }));
  const propias = [asignacion(100, { fecha_asignacion: '2026-11-02T17:00:00Z', fecha_programada: cal[0].fecha_programada, estado_formulario: 'aprobada', tipo_visita: 'levantamiento_tecnico' }),
    asignacion(200, { fecha_asignacion: '2026-11-12T17:00:00Z', estado_formulario: 'borrador' }), asignacion(201, { fecha_asignacion: '2026-10-12T17:00:00Z', estado_formulario: null }), asignacion(202, { fecha_asignacion: '2026-11-12T17:00:00Z', estado_formulario: null })];
  const ref = (fila, estado) => ({ asignacion_id: fila.asignacion_id, visita_tecnica_id: id(8000 + Number(fila.asignacion_id.slice(-6))), meliponario_id: fila.meliponario_id, nombre_meliponario: fila.nombre_meliponario, estado_formulario: estado, estado });
  const referencias = rol === 4 ? [ref(cal[0], 'aprobada'), ref(propias[1], 'borrador')] : [ref(cal[1], 'enviada')];
  const grupos = [0, 1].map(i => ({ id: id(3001 + i), nombre: 'Equipo ' + (i + 1), zona_id: zonas[i].id, coordinador_id: actor, activo: true }));
  const miembros = grupos.map(g => ({ grupo_id: g.id, usuario_id: id(7010), nombre: 'Ana', apellidos: 'Pérez', fecha_inicio: '2026-11-01T17:00:00Z' }));
  const agenda = [0, 1, 2, 3].map(i => ({ meliponario_id: id(1000 + i), nombre: 'Meliponario ' + i, localidad: 'Valladolid', zona_id: zonas[i % 2].id, zona_nombre: zonas[i % 2].nombre,
    estado_tecnico: ['primera_visita_pendiente', 'captura_tecnica', 'revision_tecnica', 'verificado'][i], verificado_tecnicamente: i === 3,
    asignacion_activa_id: i === 1 || i === 2 ? id(101 + i) : null, fecha_programada: i === 2 ? '2026-11-15' : null }));
  const detalles = Object.fromEntries(referencias.map((r, i) => [r.visita_tecnica_id, { visita: { id: r.visita_tecnica_id, asignacion_id: r.asignacion_id, fecha_visita: '2026-11-12', estado: r.estado, material_techo: 'lamina', material_piso: 'tierra', sella_orilla_tapa: false, usa_material_bajo_tapa: true, material_bajo_tapa: 'carton', alimenta_temporada: true, metodo_cosecha: 'jeringa' },
    asignacion: { id: r.asignacion_id, meliponario_id: r.meliponario_id, trabajador_id: rol === 4 ? actor : id(7010) }, especies: [{ especie_id: id(9000), nombre_comun: 'Xunáan kab', nombre_cientifico: 'Melipona beecheii', cantidad_cajas: i ? 0 : 3, cantidad_jobones: i ? null : 1 }],
    alimentacion: [{ tipo: 'energetica', opcion: 'jarabe_azucar', detalle_otro: null }], respuestas: [{ pregunta: 'material_techo', opcion: 'aluminio', respuesta_otro: null }, { pregunta: 'material_techo', opcion: 'carton', respuesta_otro: null }], revisiones: [{ comentario: 'PRIVADO', revisor_id: id(99) }] }]));
  const estado = { usuario: actor, mfa: estadoAcceso(rol), cal, propias, zonas, grupos, miembros, agenda, referencias, detalles, llamadas: [], limite: 5, despues: null, error: null };
  function query(nombre, args, tipo = 'rpc', opciones) {
    const llamada = { nombre, args, tipo, opciones, filtros: {}, desde: 0, hasta: 99 }; estado.llamadas.push(llamada);
    return { eq(k, v) { llamada.filtros[k] = v; return this; }, order() { return this; }, range(a, b) { llamada.desde = a; llamada.hasta = b; return this; }, abortSignal() { return this; },
      then(ok, error) {
        let r;
        if (nombre === 'kaabmap_mfa_estado') r = { data: { ...estado.mfa }, error: null };
        else if (nombre === 'km_campo_bandeja') {
          const total = args.p_estado === 'pendientes' ? 2 : 3;
          r = { data: { rol_id: rol, total, zonas: estado.zonas, solicitudes: Array.from({ length: Math.min(args.p_limite, total - args.p_offset) }, (_, i) => ({ id: id(12000 + args.p_offset + i), estado: args.p_estado === 'pendientes' ? 'enviada' : 'aprobada' })) }, error: null };
        } else if (nombre === 'obtener_formulario_tecnico') r = { data: estado.detalles[args.p_visita_tecnica_id], error: null };
        else {
          let filas = nombre.includes('calendario') ? estado.cal.filter(f => f.fecha_programada >= args.p_fecha_inicio && f.fecha_programada <= args.p_fecha_fin)
            : nombre === 'mis_visitas_tecnicas_trabajador_detalle' ? estado.propias : nombre === 'coord_agenda_visitas_tecnicas' ? estado.agenda : nombre === 'grupos_trabajo' ? estado.grupos : nombre === 'coord_mis_grupos_trabajadores' ? estado.miembros : estado.referencias;
          filas = filas.filter(f => Object.entries(llamada.filtros).every(([k, v]) => f[k] === v));
          r = { data: filas.slice(llamada.desde, Math.min(llamada.hasta + 1, llamada.desde + estado.limite)), count: filas.length, error: null };
        }
        if (estado.error && nombre !== 'kaabmap_mfa_estado') r.error = estado.error;
        estado.despues?.(r, llamada);
        return Promise.resolve(r).then(ok, error);
      } };
  }
  const cliente = { auth: { getUser: async () => ({ data: { user: { id: estado.usuario } }, error: null }) }, rpc: (n, a = {}, o) => query(n, a, 'rpc', o),
    from: n => ({ select: (campos, opciones) => query(n, { campos }, 'tabla', opciones) }) };
  return { estado, cliente, actor };
}
