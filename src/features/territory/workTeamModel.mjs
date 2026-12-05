export function nombrePersonal(persona) {
  return [persona?.nombre, persona?.apellidos].filter(Boolean).join(' ').trim() || 'Nombre no disponible';
}

export function etiquetasPersonal(personas) {
  const nombres = new Map();
  for (const persona of personas) {
    const nombre = nombrePersonal(persona);
    nombres.set(nombre, (nombres.get(nombre) || 0) + 1);
  }
  return persona => {
    const nombre = nombrePersonal(persona);
    const id = persona.id ?? persona.usuario_id;
    return nombres.get(nombre) > 1 ? nombre + ' · cuenta ' + id.slice(-8) : nombre;
  };
}

export function periodoVigente(fila, ahora = Date.now()) {
  return Date.parse(fila.fecha_inicio) <= ahora && (!fila.fecha_fin || ahora < Date.parse(fila.fecha_fin));
}

export function coberturaVigente(asignaciones, usuarioId, zonaId) {
  if (!asignaciones) return null;
  return asignaciones.some(fila => fila.usuario_id === usuarioId && fila.zona_id === zonaId && fila.vigente === true);
}

export function periodosSinDuplicados(filas) {
  const porId = new Map();
  const campos = ['usuario_id', 'zona_id', 'vigente', 'fecha_inicio', 'fecha_fin'];
  for (const fila of filas) {
    if (!fila?.id || !fila.usuario_id || typeof fila.vigente !== 'boolean') {
      throw new Error('La consulta no identifica todos los períodos territoriales.');
    }
    const anterior = porId.get(fila.id);
    if (anterior && campos.some(campo => anterior[campo] !== fila[campo])) {
      throw new Error('Supabase devolvió estados contradictorios para un mismo período territorial.');
    }
    if (!anterior) porId.set(fila.id, fila);
  }
  return [...porId.values()];
}
