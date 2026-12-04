// Datos fabricados solo para pruebas sin conexión. No son registros de CIATEJ.
export const actorAuditoria = '00000000-0000-4000-8000-000000000001';
export const personaAuditoria = '00000000-0000-4000-8000-000000000002';
export const filtrosAuditoria = { inicio: '2026-12-01', fin: '2026-12-31', tabla: '', actorId: '', accion: '' };
export function eventoAuditoria(cambios = {}) {
  return { id: 125, ocurrido_en: '2026-12-03T18:30:00-06:00', actor_id: personaAuditoria,
    actor_nombre: 'Persona de prueba', actor_rol_id: 1, actor_rol: 'Administrador general',
    origen: 'web', operacion_api: 'admin_cambiar_rol_usuario', tabla: 'perfiles',
    registro_id: '00000000-0000-4000-8000-000000000003', registro_etiqueta: 'Cuenta de prueba',
    meliponario_id: null, operacion: 'UPDATE', accion: 'rol_cambiado', descripcion: 'Cambio de rol de la cuenta de prueba.',
    cambios: { campos: ['rol_id'], anterior: { rol_id: 5 }, nuevo: { rol_id: 4 } },
    cambios_legibles: [{ campo: 'rol_id', etiqueta: 'Rol', anterior: 'Cliente', nuevo: 'Trabajador de campo' }],
    ...cambios };
}
export function exportacionAuditoria(cambios = {}) {
  return { exportacion_id: '00000000-0000-4000-8000-000000000010', formato: 'csv',
    generado_en: '2026-12-04T00:35:00Z', eventos: [eventoAuditoria()],
    eventos_exportados: 1, eventos_coincidentes: 1, truncado: false, maximo: 10000,
    filtros: { desde: '2026-12-01T06:00:00Z', hasta: '2027-01-01T06:00:00Z' }, ...cambios };
}
