import { validId } from '../territory/territoryApi.mjs';
import { fechaValida, hoyMexico, sumarDias } from '../visits/fechasVisita.mjs';

export const TAMANO_PAGINA = 50;
export const MAXIMO_EXPORTACION = 10000;
export const ZONA_AUDITORIA = 'America/Mexico_City';
export const ACCIONES_AUDITORIA = Object.freeze({
  creado: 'Creación', actualizado: 'Actualización', eliminado: 'Eliminación',
  rol_cambiado: 'Cambio de rol', estado_cambiado: 'Cambio de estado',
  reactivado: 'Reactivación', desactivado: 'Desactivación',
  exportado: 'Exportación',
});
const ENTIDADES = Object.freeze({
  perfiles: 'Cuentas de usuario', meliponarios: 'Meliponarios', especies: 'Catálogo de especies',
  productos: 'Catálogo de productos', zonas: 'Zonas de trabajo', grupos_trabajo: 'Equipos de trabajo',
  visitas_tecnicas: 'Visitas técnicas', formularios_tecnicos: 'Fichas técnicas',
  exportaciones_bitacora: 'Exportaciones de auditoría',
});
const ROLES = Object.freeze({ 1: 'Administrador general', 2: 'Investigador de consulta',
  3: 'Coordinador de campo', 4: 'Trabajador de campo', 5: 'Cliente' });
const objeto = valor => valor !== null && typeof valor === 'object' && !Array.isArray(valor);
const texto = valor => typeof valor === 'string' ? valor.trim() : '';
const incompleta = () => new Error('La bitácora llegó incompleta o con datos no válidos. Actualiza la consulta.');
const partesDia = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA_AUDITORIA,
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  second: '2-digit', hourCycle: 'h23' });

export function nombreLegible(valor) {
  const cadena = texto(valor).replaceAll('_', ' ');
  return cadena ? cadena.charAt(0).toLocaleUpperCase('es-MX') + cadena.slice(1) : 'Sin dato';
}
export const nombreEntidad = tabla => ENTIDADES[tabla] || nombreLegible(tabla);
export const nombreAccion = accion => ACCIONES_AUDITORIA[accion] || nombreLegible(accion);
export const nombreRol = rol => ROLES[Number(rol)] || 'Rol no disponible';

export function periodoAuditoria(modo = 'mes', referencia = hoyMexico()) {
  if (!fechaValida(referencia)) throw new Error('Selecciona una fecha válida para el período.');
  if (modo === 'semana') {
    const lunes = sumarDias(referencia, -((new Date(referencia + 'T12:00:00Z').getUTCDay() + 6) % 7));
    return { inicio: lunes, fin: sumarDias(lunes, 6) };
  }
  if (modo === 'ano') return { inicio: referencia.slice(0, 4) + '-01-01', fin: referencia.slice(0, 4) + '-12-31' };
  if (modo !== 'mes') throw new Error('Elige semana, mes o año.');
  const inicio = referencia.slice(0, 7) + '-01';
  const siguiente = new Date(inicio + 'T12:00:00Z');
  siguiente.setUTCMonth(siguiente.getUTCMonth() + 1);
  return { inicio, fin: sumarDias(siguiente.toISOString().slice(0, 10), -1) };
}

// El día final de la interfaz se incluye completo. La RPC usa p_hasta exclusivo.
// Intl conserva el horario de CDMX incluso cuando el navegador está en otra zona.
export function inicioDiaMexico(fecha) {
  if (!fechaValida(fecha)) throw new Error('Selecciona una fecha válida.');
  const objetivo = Date.parse(fecha + 'T00:00:00Z');
  let instante = objetivo + 6 * 3600000;
  for (let vuelta = 0; vuelta < 4; vuelta++) {
    const partes = Object.fromEntries(partesDia.formatToParts(instante)
      .filter(parte => parte.type !== 'literal').map(parte => [parte.type, Number(parte.value)]));
    const representado = Date.UTC(partes.year, partes.month - 1, partes.day, partes.hour, partes.minute, partes.second);
    if (representado === objetivo) return new Date(instante).toISOString();
    instante += objetivo - representado;
  }
  throw new Error('No se pudo determinar el inicio de ese día en CDMX.');
}

export function validarFiltrosAuditoria(entrada) {
  if (!entrada || !fechaValida(entrada.inicio) || !fechaValida(entrada.fin) || entrada.fin < entrada.inicio)
    throw new Error('Selecciona fechas válidas; la fecha final debe ser igual o posterior a la inicial.');
  const consulta = { inicio: entrada.inicio, fin: entrada.fin, tabla: texto(entrada.tabla),
    actorId: texto(entrada.actorId), accion: texto(entrada.accion),
    registroId: texto(entrada.registroId), meliponarioId: texto(entrada.meliponarioId) };
  if (consulta.actorId && !validId(consulta.actorId) || consulta.meliponarioId && !validId(consulta.meliponarioId))
    throw new Error('Selecciona una persona o un meliponario válido.');
  if (consulta.tabla && !/^[a-z_][a-z0-9_]*(?:\.[a-z_][a-z0-9_]*)?$/i.test(consulta.tabla) ||
      consulta.tabla.length > 128 || consulta.accion.length > 100 || consulta.registroId.length > 256)
    throw new Error('Los filtros no son válidos. Vuelve a seleccionarlos.');
  return consulta;
}

export function argumentosAuditoria(entrada) {
  const consulta = validarFiltrosAuditoria(entrada);
  return { p_tabla: consulta.tabla || null, p_registro_id: consulta.registroId || null,
    p_meliponario_id: consulta.meliponarioId || null, p_actor_id: consulta.actorId || null,
    p_accion: consulta.accion || null, p_desde: inicioDiaMexico(consulta.inicio),
    p_hasta: inicioDiaMexico(sumarDias(consulta.fin, 1)) };
}

export function idEvento(valor) {
  const cadena = typeof valor === 'number' && Number.isSafeInteger(valor) ? String(valor)
    : typeof valor === 'string' ? valor : '';
  if (!/^[1-9]\d*$/.test(cadena) || BigInt(cadena) > 9223372036854775807n) throw incompleta();
  return cadena;
}
const fechaHoraValida = valor => typeof valor === 'string' && /(?:Z|[+-]\d{2}:?\d{2})$/.test(valor) &&
  Number.isFinite(Date.parse(valor));

export function normalizarEventosAuditoria(filas, entrada, antesDeId = null) {
  if (!Array.isArray(filas)) throw incompleta();
  const filtros = argumentosAuditoria(entrada), vistos = new Set();
  const cursor = antesDeId === null ? null : idEvento(antesDeId);
  return filas.map(fila => {
    if (!objeto(fila) || !fechaHoraValida(fila.ocurrido_en) || !texto(fila.tabla) || !texto(fila.accion)) throw incompleta();
    const id = idEvento(fila.id);
    const instante = Date.parse(fila.ocurrido_en);
    if (vistos.has(id) || cursor && BigInt(id) >= BigInt(cursor) ||
        instante < Date.parse(filtros.p_desde) || instante >= Date.parse(filtros.p_hasta) ||
        filtros.p_actor_id && fila.actor_id !== filtros.p_actor_id ||
        filtros.p_tabla && fila.tabla !== filtros.p_tabla || filtros.p_accion && fila.accion !== filtros.p_accion ||
        filtros.p_registro_id && String(fila.registro_id) !== filtros.p_registro_id ||
        filtros.p_meliponario_id && fila.meliponario_id !== filtros.p_meliponario_id) throw incompleta();
    if (fila.cambios_legibles != null && (!Array.isArray(fila.cambios_legibles) ||
        fila.cambios_legibles.some(cambio => !objeto(cambio) || !texto(cambio.campo)))) throw incompleta();
    if (fila.cambios != null && !objeto(fila.cambios)) throw incompleta();
    vistos.add(id);
    return { id, ocurrido_en: fila.ocurrido_en, actor_id: fila.actor_id ?? null,
      actor_nombre: texto(fila.actor_nombre) || (fila.actor_id ? 'Nombre no disponible' : 'Sistema'),
      actor_rol_id: fila.actor_rol_id ?? null, actor_rol: texto(fila.actor_rol) ||
        (fila.actor_rol_id ? nombreRol(fila.actor_rol_id) : 'Sin rol registrado'),
      origen: texto(fila.origen), operacion_api: texto(fila.operacion_api), tabla: fila.tabla,
      registro_id: fila.registro_id == null ? null : String(fila.registro_id),
      registro_etiqueta: texto(fila.registro_etiqueta) || nombreEntidad(fila.tabla),
      meliponario_id: fila.meliponario_id ?? null, operacion: texto(fila.operacion),
      accion: fila.accion, descripcion: texto(fila.descripcion),
      cambios: fila.cambios || {}, cambios_legibles: fila.cambios_legibles ?? null };
  });
}

export function cambiosEvento(evento) {
  if (Array.isArray(evento.cambios_legibles)) return evento.cambios_legibles.map(cambio => ({
    campo: cambio.campo, etiqueta: texto(cambio.etiqueta) || nombreLegible(cambio.campo),
    anterior: cambio.anterior, nuevo: cambio.nuevo,
    tieneAnterior: evento.operacion !== 'INSERT' && Object.hasOwn(cambio, 'anterior'),
    tieneNuevo: evento.operacion !== 'DELETE' && Object.hasOwn(cambio, 'nuevo'),
  }));
  const anterior = objeto(evento.cambios?.anterior) ? evento.cambios.anterior : {};
  const nuevo = objeto(evento.cambios?.nuevo) ? evento.cambios.nuevo : {};
  const campos = Array.isArray(evento.cambios?.campos) ? evento.cambios.campos
    : [...new Set([...Object.keys(anterior), ...Object.keys(nuevo)])];
  return campos.filter(campo => typeof campo === 'string').map(campo => ({ campo, etiqueta: nombreLegible(campo),
    anterior: anterior[campo], nuevo: nuevo[campo],
    tieneAnterior: Object.hasOwn(anterior, campo), tieneNuevo: Object.hasOwn(nuevo, campo) }));
}

export function valorCambio(valor, presente = true) {
  if (!presente) return 'No aplica';
  if (valor === null || valor === undefined) return '(vacío)';
  if (typeof valor === 'boolean') return valor ? 'Sí' : 'No';
  if (typeof valor === 'string') return valor || '(vacío)';
  return JSON.stringify(valor);
}

export function normalizarPaginaAuditoria(data, consulta, antesDeId = null) {
  if (!objeto(data) || !Object.hasOwn(data, 'siguiente_antes_de_id')) throw incompleta();
  const eventos = normalizarEventosAuditoria(data.eventos, consulta, antesDeId);
  if (eventos.length > TAMANO_PAGINA) throw incompleta();
  const siguiente = data.siguiente_antes_de_id == null ? null : idEvento(data.siguiente_antes_de_id);
  if (siguiente && (!eventos.length || antesDeId !== null && BigInt(siguiente) >= BigInt(idEvento(antesDeId)) ||
      eventos.some(evento => BigInt(siguiente) > BigInt(evento.id)))) throw incompleta();
  return { eventos, siguiente };
}

export function normalizarExportacionAuditoria(data, consulta, formato) {
  if (!objeto(data) || !['csv', 'xlsx'].includes(formato) || data.formato !== formato ||
      !fechaHoraValida(data.generado_en) || !['string', 'number'].includes(typeof data.exportacion_id) ||
      !String(data.exportacion_id) || typeof data.filtros !== 'string') throw incompleta();
  const { eventos_exportados: incluidos, eventos_coincidentes: total, truncado, maximo } = data;
  if (![incluidos, total, maximo].every(Number.isSafeInteger) || incluidos < 0 || total < incluidos ||
      maximo < 1 || maximo > MAXIMO_EXPORTACION || incluidos !== Math.min(total, maximo) ||
      typeof truncado !== 'boolean' || truncado !== (total > incluidos)) throw incompleta();
  const eventos = normalizarEventosAuditoria(data.eventos, consulta);
  if (eventos.length !== incluidos) throw incompleta();
  return { eventos, formato, exportacionId: String(data.exportacion_id), generadoEn: data.generado_en,
    incluidos, total, truncado, maximo, consulta: validarFiltrosAuditoria(consulta), filtrosServidor: data.filtros };
}
