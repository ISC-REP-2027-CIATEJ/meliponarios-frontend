import { fechaValida, fechaVisible, horaVisible, hoyMexico, instanteVisible, sumarDias, tiposVisita } from './fechasVisita.mjs';
import { validId } from '../territory/territoryApi.mjs';
import { crearMapaColores, TIPOS_GRAFICA } from '../research/researchCharts.mjs';
import { lunesSemana, serieSemanal } from './reportePeriodo.mjs';
import { graficasTecnicas } from './reporteActividadModel.mjs';

export const FILTROS_REPORTE_VISITAS = Object.freeze({ trabajador: '', localidad: '', tipo: '', asignacion: '', ficha: '', busqueda: '', programacion: '', semana: '', especie: '' });
export const GRAFICAS_REPORTE_VISITAS = Object.freeze({ trabajadores: 'horizontal', fichas: 'dona', tipos: 'dona', localidades: 'horizontal', semanas: 'vertical' });
export const GRAFICAS_REPORTE_TRABAJADOR = Object.freeze({ tipos: 'horizontal', fichas: 'dona', localidades: 'horizontal', semanas: 'vertical' });
export const nombreConsultaVisitas = fuente => fuente === 'actividad' ? 'Actividad de campo y contexto actual de la cuenta' : fuente === 'agenda' ? 'Agenda por fecha programada' : fuente === 'asignaciones' ? 'Asignaciones vigentes por fecha de asignación' : 'Historial por fecha de asignación';
export const SIN_DATO = '__sin_dato__';
export const esCoordinador = usuario => Number(usuario?.roleId) === 3;
const estados = Object.freeze({ asignada: 'Asignada', vigente: 'Vigente', cancelada: 'Cancelada', finalizada: 'Finalizada', completada: 'Completada', borrador: 'Borrador', enviada: 'Enviada', aprobada: 'Aprobada', correccion: 'Corrección solicitada', en_revision: 'En revisión', correccion_solicitada: 'Corrección solicitada', requiere_correccion: 'Requiere corrección' });
export const etiquetaVisita = valor => valor ? estados[valor] || valor.replaceAll('_', ' ').replace(/^./, letra => letra.toUpperCase()) : 'Sin ficha registrada';
export const etiquetaTipo = valor => tiposVisita[valor] || etiquetaVisita(valor);
const incompleto = () => new Error('La respuesta del reporte está incompleta o contiene visitas repetidas. Actualiza la consulta para comprobar los datos.');
const texto = valor => typeof valor === 'string' && valor.trim() ? valor.trim() : null;
const opcional = valor => valor === null || typeof valor === 'string';
const estado = valor => texto(valor)?.toLocaleLowerCase('es-MX') || null;
const instanteValido = valor => typeof valor === 'string' && fechaValida(valor.slice(0, 10)) && /[T ]\d{2}:/.test(valor) && /(?:Z|[+-]\d{2}(?::?\d{2})?)$/.test(valor) && Number.isFinite(Date.parse(valor));

export function periodoVisitas(preset = 'mes', hoy = hoyMexico()) {
  if (!fechaValida(hoy)) throw new Error('Selecciona una fecha válida.');
  if (preset === 'semana' || preset === 'semanaAnterior') {
    const inicio = sumarDias(lunesSemana(hoy), preset === 'semanaAnterior' ? -7 : 0);
    return { inicio, fin: sumarDias(inicio, 6) };
  }
  if (preset === 'anio') return { inicio: hoy.slice(0, 4) + '-01-01', fin: hoy.slice(0, 4) + '-12-31' };
  if (preset === '30dias') return { inicio: sumarDias(hoy, -29), fin: hoy };
  const primero = hoy.slice(0, 7) + '-01';
  if (preset === 'anterior') {
    const fin = sumarDias(primero, -1);
    return { inicio: fin.slice(0, 7) + '-01', fin };
  }
  const siguiente = new Date(primero + 'T12:00:00Z');
  siguiente.setUTCMonth(siguiente.getUTCMonth() + 1);
  return { inicio: primero, fin: sumarDias(siguiente.toISOString().slice(0, 10), -1) };
}

export function validarConsultaVisitas(consulta) {
  if (!consulta || !['agenda', 'historial', 'asignaciones', 'actividad'].includes(consulta.fuente)) throw new Error('Elige el tipo de reporte.');
  if (consulta.fuente === 'historial' && !validId(consulta.meliponario)) throw new Error('Selecciona un meliponario por su nombre.');
  if (consulta.fuente === 'historial' && consulta.todoHistorial === true) return { fuente: 'historial', meliponario: consulta.meliponario, todoHistorial: true, inicio: null, fin: null };
  if (consulta.fuente === 'asignaciones' && consulta.todoHistorial === true) return { fuente: 'asignaciones', meliponario: null, todoHistorial: true, inicio: null, fin: null };
  if (!fechaValida(consulta.inicio) || !fechaValida(consulta.fin) || consulta.fin < consulta.inicio) throw new Error('Revisa las fechas de inicio y fin.');
  if (['agenda', 'actividad'].includes(consulta.fuente) && (Date.parse(consulta.fin) - Date.parse(consulta.inicio)) / 86400000 > 365) throw new Error('Consulta hasta un año (366 días) por reporte.');
  return { fuente: consulta.fuente, meliponario: consulta.fuente === 'historial' ? consulta.meliponario : null, inicio: consulta.inicio, fin: consulta.fin, todoHistorial: false };
}

export function normalizarVisitasReporte(rows, consulta, meliponario = null) {
  if (!Array.isArray(rows)) throw incompleto();
  const ids = new Set();
  return rows.map(row => {
    if (!validId(row.asignacion_id) || ids.has(row.asignacion_id) || !opcional(row.trabajador_nombre) ||
        !texto(row.tipo_visita) || !texto(row.estado_asignacion) || !opcional(row.estado_formulario)) throw incompleto();
    ids.add(row.asignacion_id);
    const esAgenda = consulta.fuente === 'agenda';
    if (esAgenda && (!validId(row.meliponario_id) || !texto(row.nombre_meliponario) || !opcional(row.localidad_nombre) ||
      !fechaValida(row.fecha_programada) || row.fecha_programada < consulta.inicio || row.fecha_programada > consulta.fin ||
      !opcional(row.hora_programada) || row.hora_programada && !/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?$/.test(row.hora_programada))) throw incompleto();
    if (!esAgenda && (!meliponario || meliponario.id !== consulta.meliponario || !instanteValido(row.fecha_asignacion) ||
      ![row.fecha_envio, row.fecha_aprobacion].every(valor => valor === null || instanteValido(valor)))) throw incompleto();
    return {
      id: row.asignacion_id, meliponarioId: esAgenda ? row.meliponario_id : meliponario.id,
      nombre: esAgenda ? row.nombre_meliponario.trim() : meliponario.nombre,
      localidad: esAgenda ? texto(row.localidad_nombre) : meliponario.localidad,
      trabajador: texto(row.trabajador_nombre), tipo: row.tipo_visita.trim(), estadoAsignacion: estado(row.estado_asignacion), estadoFicha: estado(row.estado_formulario),
      fecha: esAgenda ? row.fecha_programada : new Date(row.fecha_asignacion).toISOString(),
      dia: esAgenda ? row.fecha_programada : hoyMexico(new Date(row.fecha_asignacion)),
      hora: esAgenda ? row.hora_programada || null : null,
      enviada: esAgenda ? null : row.fecha_envio, aprobada: esAgenda ? null : row.fecha_aprobacion,
    };
  }).filter(fila => consulta.todoHistorial || fila.dia >= consulta.inicio && fila.dia <= consulta.fin);
}

export function opcionesFiltrosVisitas(filas) {
  const opciones = (campo, etiqueta) => [...new Set(filas.map(fila => fila[campo] || SIN_DATO))].map(id => ({ id, nombre: etiqueta ? etiqueta(id === SIN_DATO ? null : id) : id === SIN_DATO ? 'Sin dato registrado' : id })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  return { trabajadores: opciones('trabajador'), localidades: opciones('localidad'), tipos: opciones('tipo', etiquetaTipo), asignaciones: opciones('estadoAsignacion', etiquetaVisita), fichas: opciones('estadoFicha', etiquetaVisita) };
}
const buscarTexto = valor => String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es-MX');
export function filtrarVisitasReporte(filas, filtros = FILTROS_REPORTE_VISITAS) {
  const campos = { trabajador: 'trabajador', localidad: 'localidad', tipo: 'tipo', asignacion: 'estadoAsignacion', ficha: 'estadoFicha' };
  const busqueda = buscarTexto(filtros.busqueda).trim();
  return filas.filter(fila => Object.entries(campos).every(([filtro, campo]) => !filtros[filtro] || (fila[campo] || SIN_DATO) === filtros[filtro]) &&
    (!filtros.programacion || Boolean(Object.hasOwn(fila, 'fechaProgramada') ? fila.fechaProgramada : fila.fecha) === (filtros.programacion === 'con_fecha')) &&
    (!filtros.semana || (() => { const fecha = Object.hasOwn(fila, 'fechaProgramada') ? fila.fechaProgramada : fila.fecha; return fechaValida(fecha) && lunesSemana(fecha) === filtros.semana; })()) &&
    (!filtros.especie || fila.especiesTecnicas?.includes(filtros.especie)) &&
    (!busqueda || buscarTexto([fila.nombre, fila.localidad, fila.trabajador, etiquetaTipo(fila.tipo)].join(' ')).includes(busqueda)));
}

export function resumenVisitas(filas, consulta) {
  const programacionDisponible = consulta?.fuente !== 'historial' && (['agenda', 'actividad', 'asignaciones'].includes(consulta?.fuente) || filas.some(f => Object.hasOwn(f, 'fechaProgramada') || fechaValida(f.fecha)));
  const agrupar = campo => {
    const grupos = new Map();
    filas.forEach(fila => { const clave = fila[campo] || SIN_DATO; grupos.set(clave, (grupos.get(clave) || 0) + 1); });
    return [...grupos].map(([id, total]) => ({ id, nombre: campo === 'estadoFicha' ? etiquetaVisita(id === SIN_DATO ? null : id) : campo === 'tipo' ? etiquetaTipo(id) : id === SIN_DATO ? campo === 'localidad' ? 'Sin localidad registrada' : 'Sin trabajador registrado' : id, total })).sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, 'es'));
  };
  return { visitas: filas.length, meliponarios: new Set(filas.map(fila => fila.meliponarioId)).size,
    enviadas: filas.filter(fila => fila.estadoFicha === 'enviada').length, aprobadas: filas.filter(fila => fila.estadoFicha === 'aprobada').length,
    trabajadores: agrupar('trabajador'), fichas: agrupar('estadoFicha'), tipos: agrupar('tipo'), localidades: agrupar('localidad'), semanas: programacionDisponible ? serieSemanal(filas, consulta) : [],
    sinProgramar: programacionDisponible ? filas.filter(fila => fila.fechaProgramada === null && fila.estadoAsignacion !== 'cancelada').length : null,
    programadas: programacionDisponible ? filas.filter(fila => (Object.hasOwn(fila, 'fechaProgramada') ? fila.fechaProgramada : fechaValida(fila.fecha)) && fila.estadoAsignacion !== 'cancelada').length : null,
    canceladas: filas.filter(fila => fila.estadoAsignacion === 'cancelada').length,
    validacion: filas.filter(fila => ['enviada', 'en_revision'].includes(fila.estadoFicha)).length,
    porCapturar: filas.filter(fila => fila.estadoFicha === null && fila.estadoAsignacion !== 'cancelada').length, localidadesTotal: new Set(filas.map(fila => fila.localidad).filter(Boolean)).size };
}
export function graficasVisitas(resumen, opciones = GRAFICAS_REPORTE_VISITAS, rol = 3, colores = {}) {
  for (const tipo of Object.values(opciones)) if (!TIPOS_GRAFICA[tipo]) throw new Error('Tipo de gráfica no disponible.');
  return [
    rol === 4 ? { id: 'tipos', titulo: 'Mis tipos de visita', unidad: 'Visitas', etiquetaCentro: 'visitas', tipo: opciones.tipos || 'horizontal', filas: resumen.tipos, nota: 'Solo se incluyen las visitas que el backend autoriza para tu cuenta.' }
      : { id: 'trabajadores', titulo: 'Visitas por trabajador', unidad: 'Visitas', etiquetaCentro: 'visitas', tipo: opciones.trabajadores || 'horizontal', filas: resumen.trabajadores, nota: 'Agrupación por nombre. Las personas con el mismo nombre se muestran juntas.' },
    { id: 'fichas', titulo: 'Estado actual de las fichas', unidad: 'Visitas', etiquetaCentro: 'visitas', tipo: opciones.fichas || 'dona', filas: resumen.fichas, nota: 'Cada visita cuenta una vez según el estado actual de su ficha.' },
    ...(rol === 3 ? [{ id: 'tipos', titulo: 'Visitas por tipo', unidad: 'Visitas', etiquetaCentro: 'visitas', tipo: opciones.tipos || 'dona', filas: resumen.tipos, nota: 'Una visita por asignación consultada.' }] : []),
    { id: 'localidades', titulo: 'Visitas por localidad', unidad: 'Visitas', etiquetaCentro: 'visitas', tipo: opciones.localidades || 'horizontal', filas: resumen.localidades || [], nota: 'Distribución territorial de las visitas del alcance elegido.' },
    ...(resumen.programadas === null ? [] : [{ id: 'semanas', titulo: 'Visitas programadas por semana', unidad: 'Visitas con fecha', etiquetaCentro: 'visitas', tipo: opciones.semanas || 'vertical', filas: resumen.semanas || [], nota: 'Semanas de lunes a domingo. Solo fechas programadas dentro del período; se excluyen canceladas. Las semanas inicial y final pueden ser parciales.' }]),
  ].map(g => ({ ...g, colores: colores[g.id] || crearMapaColores([...g.filas.map(f => f.id), 'otras']) }));
}
export const indicadoresVisitas = resumen => [['Visitas del alcance', resumen.visitas], ['Meliponarios', resumen.meliponarios], ['Con fecha programada', resumen.programadas], ['Sin programar', resumen.sinProgramar], ['Fichas en validación', resumen.validacion], ['Fichas aprobadas', resumen.aprobadas], ['Fichas por capturar', resumen.porCapturar], ['Localidades', resumen.localidadesTotal]];
const congelar = objeto => { if (objeto && typeof objeto === 'object') { Object.values(objeto).forEach(congelar); Object.freeze(objeto); } return objeto; };
export function crearReporteCoordinador({ datos, filtros = FILTROS_REPORTE_VISITAS, seleccion = [], alcance, graficas = GRAFICAS_REPORTE_VISITAS, incluirGraficas = true, ahora = new Date().toISOString() }) {
  if (!datos || !validId(datos.actor) || !Array.isArray(datos.filas) || !Number.isFinite(Date.parse(datos.fechaConsulta))) throw new Error('Consulta las visitas antes de generar el reporte.');
  const rol = Number(datos.rol ?? 3);
  if (![3, 4].includes(rol) || datos.consulta.fuente === 'asignaciones' && rol !== 4) throw new Error('La cuenta no corresponde a este reporte.');
  if (new Set(datos.filas.map(fila => fila.id)).size !== datos.filas.length) throw incompleto();
  const modo = alcance || (seleccion.length ? 'seleccionados' : 'filtrados');
  if (!['seleccionados', 'filtrados'].includes(modo)) throw new Error('Elige el alcance del reporte.');
  const ids = new Set(seleccion);
  const filtradas = filtrarVisitasReporte(datos.filas, filtros);
  const filas = filtradas.filter(fila => modo !== 'seleccionados' || ids.has(fila.id));
  if (!filas.length && !(datos.consulta.fuente === 'actividad' && datos.contexto && modo === 'filtrados')) throw new Error('No hay visitas en el alcance seleccionado.');
  const copia = JSON.parse(JSON.stringify(filas));
  const rango = datos.consulta.todoHistorial ? datos.consulta.fuente === 'asignaciones' ? 'Todas las asignaciones vigentes' : 'Todo el historial consultable' : fechaVisible(datos.consulta.inicio) + ' al ' + fechaVisible(datos.consulta.fin);
  const opciones = opcionesFiltrosVisitas(datos.filas);
  const criterio = (nombre, valor, lista) => [nombre, valor ? lista.find(opcion => opcion.id === valor)?.nombre || 'Sin correspondencia' : 'Todos'];
  const criterios = [
    ['Tipo de consulta', nombreConsultaVisitas(datos.consulta.fuente)],
    ['Período', rango], ['Meliponario', datos.meliponario?.nombre || 'Todos los consultados'],
    rol === 4 ? ['Trabajador', 'Cuenta propia autenticada'] : criterio('Trabajador', filtros.trabajador, opciones.trabajadores), criterio('Localidad', filtros.localidad, opciones.localidades),
    criterio('Tipo de visita', filtros.tipo, opciones.tipos), criterio('Asignación', filtros.asignacion, opciones.asignaciones), criterio('Ficha técnica', filtros.ficha, opciones.fichas),
    ...(rol === 4 ? [['Programación', filtros.programacion === 'sin_fecha' ? 'Sin fecha programada' : filtros.programacion === 'con_fecha' ? 'Con fecha programada' : 'Todas']] : []),
    ['Búsqueda', filtros.busqueda.trim() || 'Sin búsqueda'], ['Alcance', modo === 'seleccionados' ? 'Solo visitas seleccionadas' : 'Todos los resultados filtrados'],
  ];
  if (filtros.semana) criterios.push(['Semana programada', filtros.semana]);
  if (filtros.especie) criterios.push(['Especie observada', (datos.fichas || []).flatMap(f => f.especies).find(e => e.id === filtros.especie)?.nombre || 'Sin correspondencia']);
  const resumen = resumenVisitas(copia, datos.consulta);
  const colores = Object.fromEntries(graficasVisitas(resumenVisitas(datos.filas, datos.consulta), graficas, rol).map(g => [g.id, g.colores]));
  const elegidas = new Set(copia.map(f => f.id));
  const fichas = (datos.fichas || []).filter(f => elegidas.has(f.asignacionId));
  const paletasTecnicas = Object.fromEntries(graficasTecnicas(datos.fichas || [], graficas).map(g => [g.id, g.colores]));
  graficasVisitas(resumen, graficas, rol);
  return congelar({ colores, titulo: rol === 4 ? 'Reporte de mis visitas' : 'Reporte de visitas del equipo', rol, actor: datos.actor, fuente: datos.consulta.fuente, fechaConsulta: datos.fechaConsulta, generado: ahora,
    alcance: modo, criterios, resumen, filas: copia, graficas: { ...graficas }, incluirGraficas: incluirGraficas === true, fichas, paletasTecnicas, contexto: datos.contexto ? JSON.parse(JSON.stringify(datos.contexto)) : null,
    nota: datos.consulta.fuente === 'actividad' ? 'Visitas con fecha programada en el período; para el trabajador también se incluyen las vigentes sin programar asignadas en ese período. Cada asignación cuenta una sola vez. El contexto actual de la cuenta se muestra aparte y no cambia con la selección de visitas.' : datos.consulta.fuente === 'agenda' ? 'Período por fecha programada. No incluye visitas sin programación. Los estados corresponden a la consulta realizada, no al estado histórico que tenían en cada fecha.' : datos.consulta.fuente === 'asignaciones' ? 'Solo asignaciones vigentes autorizadas para tu cuenta. El período se aplica a la fecha de asignación, en horario de México. Este listado no es un historial completo de visitas finalizadas.' : 'Período por fecha de asignación, en horario de México. Los estados corresponden a la consulta realizada. Una visita tiene una fila aunque cambie su programación.' });
}

export function columnasReporteVisitas(fuente, rol = 3) {
  const columnas = [
    { id: 'nombre', titulo: 'Meliponario', ancho: 34 }, { id: 'localidad', titulo: 'Localidad', ancho: 24 },
    ...(rol === 4 ? [] : [{ id: 'trabajador', titulo: 'Trabajador', ancho: 32 }]), { id: 'tipo', titulo: 'Tipo de visita', ancho: 27 },
    { id: fuente === 'actividad' ? 'fechaAsignacion' : 'fecha', titulo: fuente === 'agenda' ? 'Fecha programada' : 'Fecha de asignación', ancho: 29 },
    ...(['asignaciones', 'actividad'].includes(fuente) ? [{ id: 'fechaProgramada', titulo: 'Fecha programada', ancho: 29 }] : []),
    ...(['agenda', 'asignaciones', 'actividad'].includes(fuente) ? [{ id: 'hora', titulo: 'Hora programada', ancho: 20 }] : []),
    { id: 'estadoAsignacion', titulo: 'Estado de asignación', ancho: 25 }, { id: 'estadoFicha', titulo: 'Estado de ficha', ancho: 27 },
    ...(fuente === 'historial' ? [{ id: 'enviada', titulo: 'Ficha enviada el', ancho: 29 }, { id: 'aprobada', titulo: 'Ficha aprobada el', ancho: 29 }] : []),
  ];
  return columnas;
}
export function valoresVisitaReporte(fila, fuente, rol = 3) {
  const valores = { nombre: fila.nombre, localidad: fila.localidad || 'Sin localidad registrada', trabajador: fila.trabajador || 'Sin trabajador registrado', tipo: etiquetaTipo(fila.tipo),
    fecha: fuente === 'agenda' ? fechaVisible(fila.fecha) : instanteVisible(fila.fecha), fechaAsignacion: fila.fechaAsignacion ? instanteVisible(fila.fechaAsignacion) : 'No disponible', fechaProgramada: fechaVisible(fila.fechaProgramada), hora: horaVisible(fila.hora),
    estadoAsignacion: etiquetaVisita(fila.estadoAsignacion), estadoFicha: etiquetaVisita(fila.estadoFicha), enviada: instanteVisible(fila.enviada), aprobada: instanteVisible(fila.aprobada) };
  return columnasReporteVisitas(fuente, rol).map(columna => valores[columna.id]);
}
