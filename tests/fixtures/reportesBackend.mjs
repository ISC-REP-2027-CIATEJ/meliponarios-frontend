// Contratos sintéticos de las RPC; nunca se importan en la aplicación.
export const id = n => '20000000-0000-4000-8000-' + String(n).padStart(12, '0');
export const instante = '2026-11-29T18:00:00Z';
export const ahora = () => Date.parse(instante);
export const calendario = (n, cambios = {}) => ({ asignacion_id: id(n), meliponario_id: id(1000 + n % 4), nombre_meliponario: 'Meliponario ' + n % 4,
  localidad_nombre: n % 2 ? 'Xocén' : 'Valladolid', fecha_programada: '2026-11-20', hora_programada: null,
  tipo_visita: n % 2 ? 'seguimiento' : 'levantamiento_tecnico', motivo_asignacion: 'PRIVADO', estado_asignacion: 'asignada', estado_formulario: n % 2 ? 'enviada' : 'aprobada', ...cambios });
export const asignacion = (n, cambios = {}) => ({ asignacion_id: id(n), meliponario_id: id(1000 + n % 4), nombre_meliponario: 'Meliponario ' + n % 4,
  localidad_nombre: 'Valladolid', fecha_asignacion: '2026-11-01T02:00:00+00:00', motivo_asignacion: 'PRIVADO', tipo_visita: 'seguimiento',
  visita_tecnica_id: id(2000 + n), estado_formulario: 'correccion', comentario_correccion: 'PRIVADO', fecha_programada: null, hora_programada: null, ...cambios });
export const registroInventario = (n, cambios = {}) => ({ id: id(n), nombre: 'Meliponario ' + n, municipioId: id(7000), municipio: 'Valladolid', localidadId: id(7001), localidad: 'Valladolid',
  zonas: [{ id: id(7002), nombre: 'Oriente' }], estadoOperativo: 'activo', visibilidad: 'publico', fechaFicha: '2026-11-25', inventarioVerificado: true,
  latitud: 20.68, longitud: -88.2, inventario: [{ especieId: id(7003), nombreComun: 'Xunáan kab', nombreCientifico: 'Melipona beecheii', cajas: 0, jobones: null }], ...cambios });
export function estadoAcceso(rol, cambios = {}) {
  return { rolId: rol, obligatorio: rol === 1, factorVerificado: rol === 1, aal: rol === 1 ? 'aal2' : 'aal1', requiereVerificacion: false, ...cambios };
}
export function respuestaSnapshot(registros, args) {
  const offset = args.p_offset, limite = args.p_limite, total = registros.length, hayMas = offset + limite < total;
  return { modo: 'real', snapshotId: id(9000), fechaConsulta: instante, expiraEn: '2026-11-29T18:30:00Z',
    filtros: { fechaInicio: null, fechaFin: null, zonaId: null, municipioId: null, localidadId: null, especieId: null },
    indicadores: { totalMeliponarios: total },
    paginacion: { limite, totalRegistros: total, offset, hayMas, siguienteOffset: hayMas ? offset + limite : null, anteriorOffset: offset > 0 ? Math.max(0, offset - limite) : null },
    registros: registros.slice(offset, offset + limite) };
}
export function simularBackend(rol = 4) {
  const estado = { usuario: id(1), mfa: estadoAcceso(rol), llamadas: [], limite: 3, exacto: true, error: null, despues: null,
    tablas: { mis_visitas_tecnicas_calendario: Array.from({ length: 12 }, (_, i) => calendario(i + 20)), mis_visitas_tecnicas_trabajador_detalle: [asignacion(40), asignacion(41, { fecha_programada: '2026-11-26', hora_programada: '09:30:00' })] },
    registros: Array.from({ length: 251 }, (_, i) => registroInventario(i + 100)) };
  const cliente = {
    auth: { getUser: async () => ({ data: { user: { id: estado.usuario } }, error: null }) },
    from() { throw new Error('No debe consultar tablas ni el perfil antes de MFA.'); },
    rpc(nombre, args = {}, opciones) {
      const llamada = { nombre, args, opciones, orden: [], desde: 0, hasta: 99 }; estado.llamadas.push(llamada);
      const query = { order(campo) { llamada.orden.push(campo); return this; }, range(desde, hasta) { llamada.desde = desde; llamada.hasta = hasta; return this; }, abortSignal(signal) { llamada.signal = signal; return this; },
        then(ok, fallo) {
          let r;
          if (nombre === 'kaabmap_mfa_estado') r = { data: { ...estado.mfa }, error: estado.errorAcceso || null };
          else if (nombre === 'investigador_inventario_territorial_snapshot') r = { data: respuestaSnapshot(estado.registros, args), error: estado.error };
          else {
            const todas = estado.tablas[nombre] || [];
            r = { data: todas.slice(llamada.desde, Math.min(llamada.hasta + 1, llamada.desde + estado.limite)), count: estado.exacto ? todas.length : null, error: estado.error };
          }
          estado.despues?.(r, llamada);
          return Promise.resolve(r).then(ok, fallo);
        } };
      return query;
    } };
  return { estado, cliente };
}
