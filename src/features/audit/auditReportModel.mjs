import { cambiosEvento, nombreAccion, nombreEntidad, nombreLegible, nombreRol, valorCambio } from './auditModel.mjs';
import { fechaVisible, instanteVisible } from '../visits/fechasVisita.mjs';

export const COLUMNAS_AUDITORIA = Object.freeze([
  'Fecha y hora (CDMX)', 'Responsable', 'Acción', 'Registro', 'Origen', 'Detalle',
]);
const uuid = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const numero = valor => new Intl.NumberFormat('es-MX').format(valor);

export function textoReporte(valor, limite = 200, alternativa = 'Sin dato') {
  if (valor === null || valor === undefined || typeof valor === 'object') return alternativa;
  const cadena = String(valor).replace(uuid, '').replace(/\p{Cc}/gu, ' ')
    .replace(/\s+/g, ' ').trim();
  if (!cadena) return alternativa;
  const caracteres = Array.from(cadena);
  return caracteres.length > limite ? caracteres.slice(0, limite - 1).join('').trimEnd() + '…' : cadena;
}
const origenes = Object.freeze({
  authenticated: 'Usuario autenticado', web: 'Web', anon: 'Acceso público',
  service_role: 'Servicio del sistema', supabase_auth_admin: 'Servicio de cuentas', postgres: 'Sistema',
});
export function origenAuditoria(origen) {
  return origenes[origen] || textoReporte(origen ? nombreLegible(origen) : '', 70, 'Sin origen registrado');
}
function cambioPrincipal(cambio) {
  if (cambio.campo !== 'rol_id' && /(^id$|_id$|storage|token|metadata|uuid|^fecha_|^creado_en$|^actualizado_en$)/i.test(cambio.campo)) return false;
  const valores = [cambio.anterior, cambio.nuevo].filter(valor => valor !== null && valor !== undefined);
  return valores.every(valor => typeof valor !== 'object' && !['[', '{'].includes(String(valor).trimStart().charAt(0))) &&
    valores.some(valor => textoReporte(valor, 90, ''));
}
function valorPrincipal(cambio, lado) {
  const valor = cambio[lado];
  if (cambio.campo === 'rol_id' && typeof valor === 'number') return nombreRol(valor);
  return textoReporte(valorCambio(valor, cambio[lado === 'anterior' ? 'tieneAnterior' : 'tieneNuevo']), 70);
}
export function detalleAuditoria(evento) {
  const descripcion = textoReporte(evento.descripcion, 240,
    nombreAccion(evento.accion) + ' de ' + nombreEntidad(evento.tabla));
  if (evento.operacion !== 'UPDATE') return descripcion;
  const cambios = cambiosEvento(evento).filter(cambioPrincipal).filter(cambio => {
    const anterior = valorPrincipal(cambio, 'anterior'), nuevo = valorPrincipal(cambio, 'nuevo');
    return !(descripcion.includes(anterior) && descripcion.includes(nuevo));
  });
  const resumen = cambios.slice(0, 2).map(cambio => {
    const etiqueta = textoReporte(cambio.etiqueta, 65);
    return etiqueta + ': ' + (cambio.tieneAnterior ? valorPrincipal(cambio, 'anterior') + ' → ' : '') + valorPrincipal(cambio, 'nuevo');
  });
  if (cambios.length > 2) resumen.push('Otros cambios disponibles en la aplicación.');
  return [descripcion, ...resumen].join('\n');
}
export function filaAuditoria(evento) {
  const responsable = textoReporte(evento.actor_nombre, 120, evento.actor_id ? 'Responsable sin nombre disponible' : 'Sistema');
  const rol = textoReporte(evento.actor_rol, 70, '');
  const registro = textoReporte(evento.registro_etiqueta, 150, nombreEntidad(evento.tabla));
  const tipo = nombreEntidad(evento.tabla);
  return [instanteVisible(evento.ocurrido_en),
    [responsable, rol === 'Sin rol registrado' ? '' : rol].filter(Boolean).join('\n'),
    nombreAccion(evento.accion), [registro, tipo === registro ? '' : tipo].filter(Boolean).join('\n'),
    origenAuditoria(evento.origen), detalleAuditoria(evento)];
}
export function criteriosAuditoria(reporte) {
  const { consulta } = reporte;
  const persona = consulta.actorId ? textoReporte(reporte.responsableFiltro ||
    reporte.eventos.find(evento => evento.actor_id === consulta.actorId)?.actor_nombre, 150, 'Responsable seleccionado') : 'Todas las personas y el sistema';
  return [
    ['Período', fechaVisible(consulta.inicio) + ' al ' + fechaVisible(consulta.fin)],
    ['Generado', instanteVisible(reporte.generadoEn) + ' · CDMX'],
    ['Responsable', persona],
    ['Acción', consulta.accion ? nombreAccion(consulta.accion) : 'Todas las acciones'],
    ['Tipo de registro', consulta.tabla ? nombreEntidad(consulta.tabla) : 'Todos los tipos'],
    ['Eventos incluidos', numero(reporte.incluidos) + ' de ' + numero(reporte.total) + ' coincidentes'],
    ['Alcance', reporte.truncado ? 'PARCIAL: se alcanzó el límite de ' + numero(reporte.maximo) + '. Reduce el período o los filtros para obtener el resto.' : 'Todos los eventos que coinciden con los filtros'],
  ];
}
export const NOTA_DETALLE_AUDITORIA = 'Detalle resumido. La comparación completa de valores permanece en «Ver cambios» dentro de la aplicación.';
