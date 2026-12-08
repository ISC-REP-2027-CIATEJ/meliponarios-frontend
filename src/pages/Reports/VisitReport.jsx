import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase, comprobarConfiguracion } from '../../lib/supabase';
import { crearReportesTrabajadorApi } from '../../features/visits/reporteTrabajadorApi.mjs';
import { crearReportesCoordinadorApi } from '../../features/visits/reporteCoordinadorApi.mjs';
import { crearActividadApi } from '../../features/visits/reporteActividadApi.mjs';
import { graficasTecnicas } from '../../features/visits/reporteActividadModel.mjs';
import { singularPlural } from '../../features/reports/concordancia.mjs';
import { ContextoActividad, FichasActividad } from './ActivityDetails';
import { fechaVisible, instanteVisible } from '../../features/visits/fechasVisita.mjs';
import {
  columnasReporteVisitas, crearReporteCoordinador, FILTROS_REPORTE_VISITAS,
  filtrarVisitasReporte, GRAFICAS_REPORTE_VISITAS, GRAFICAS_REPORTE_TRABAJADOR, graficasVisitas, opcionesFiltrosVisitas,
  periodoVisitas, resumenVisitas, validarConsultaVisitas, valoresVisitaReporte, indicadoresVisitas,
} from '../../features/visits/reporteCoordinadorModel.mjs';
import ResearchChart from '../Research/ResearchChart';
import '../Research/ResearchDashboardPage.css';
import '../VisitAgenda/CoordinatorVisitReport.css';

const apis = { 3: crearReportesCoordinadorApi(supabase), 4: crearReportesTrabajadorApi(supabase) };
const actividadApi = crearActividadApi(supabase);
const boton = 'km-button', primario = 'km-button km-button--primary';
const inicial = () => ({ fuente: 'agenda', ...periodoVisitas(), todoHistorial: false, meliponario: '' });
const numero = valor => valor === null ? 'Sin dato' : new Intl.NumberFormat('es-MX').format(valor);

export default function VisitReport({ user, version = 0 }) {
  const rol = Number(user?.roleId);
  if (![3, 4].includes(rol)) return <p role="alert">Entra con la cuenta correspondiente a este reporte.</p>;
  return <Reportes key={user.id + ":" + rol} usuario={user.id} rol={rol} version={version}/>;
}

function Reportes({ usuario, rol, version }) {
  const api = apis[rol];
  const [borrador, editar] = useState(inicial);
  const [consulta, aplicar] = useState(() => validarConsultaVisitas(inicial()));
  const [revision, actualizar] = useState(0);
  const [resultado, guardar] = useState(null);
  const [catalogo, guardarCatalogo] = useState(null);
  const [revisionCatalogo, actualizarCatalogo] = useState(0);
  const [errorFormulario, avisarFormulario] = useState('');
  const [filtros, filtrar] = useState({ ...FILTROS_REPORTE_VISITAS });
  const [seleccion, seleccionar] = useState({ clave: '', ids: [] });
  const [pagina, cambiarPagina] = useState(1);
  const [graficas, configurarGraficas] = useState({ ...(rol === 4 ? GRAFICAS_REPORTE_TRABAJADOR : GRAFICAS_REPORTE_VISITAS) });
  const [vistaPrevia, abrirVistaPrevia] = useState(null);
  const cerrarVistaPrevia = useCallback(() => abrirVistaPrevia(null), []);
  const clave = `${usuario}:${version}:${revision}:${JSON.stringify(consulta)}`;
  const claveCatalogo = `${usuario}:${version}:${revisionCatalogo}`;

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => { comprobarConfiguracion(); return consulta.fuente === 'actividad' ? actividadApi.consultar(usuario, rol, consulta, { signal: controller.signal }) : api.consultar(usuario, consulta, { signal: controller.signal }); })
      .then(datos => { if (!controller.signal.aborted) guardar({ clave, datos }); })
      .catch(error => { if (!controller.signal.aborted) guardar({ clave, error: error.message }); });
    return () => controller.abort();
  }, [api, usuario, rol, consulta, clave]);

  useEffect(() => {
    if (borrador.fuente !== 'historial') return;
    const controller = new AbortController();
    Promise.resolve().then(() => { comprobarConfiguracion(); return api.catalogo(usuario, controller.signal); })
      .then(filas => { if (!controller.signal.aborted) guardarCatalogo({ clave: claveCatalogo, filas }); })
      .catch(error => { if (!controller.signal.aborted) guardarCatalogo({ clave: claveCatalogo, error: error.message }); });
    return () => controller.abort();
  }, [api, usuario, borrador.fuente, claveCatalogo]);

  let consultaBorrador = null;
  try { consultaBorrador = validarConsultaVisitas(borrador); } catch { /* El formulario explica los campos pendientes. */ }
  const pendiente = !consultaBorrador || JSON.stringify(consultaBorrador) !== JSON.stringify(consulta);
  const respuesta = resultado?.clave === clave ? resultado : null;
  const datos = !pendiente ? respuesta?.datos : null;
  const opcionesMeliponarios = catalogo?.clave === claveCatalogo ? catalogo : null;
  const opciones = useMemo(() => opcionesFiltrosVisitas(datos?.filas || []), [datos]);
  const filas = useMemo(() => filtrarVisitasReporte(datos?.filas || [], filtros), [datos, filtros]);
  const resumen = useMemo(() => resumenVisitas(filas, consulta), [filas, consulta]);
  const sinFiltrar = useMemo(() => resumenVisitas(datos?.filas || [], consulta), [datos, consulta]);
  const colores = useMemo(() => Object.fromEntries(graficasVisitas(sinFiltrar, graficas, rol).map(g => [g.id, g.colores])), [sinFiltrar, graficas, rol]);
  const paletasTecnicas = useMemo(() => Object.fromEntries(graficasTecnicas(datos?.fichas || [], graficas).map(g => [g.id, g.colores])), [datos, graficas]);
  const fichasVisibles = useMemo(() => { const ids = new Set(filas.map(f => f.id)); return (datos?.fichas || []).filter(f => ids.has(f.asignacionId)); }, [filas, datos]);
  const paneles = [...graficasVisitas(resumen, graficas, rol, colores), ...(fichasVisibles.length ? graficasTecnicas(fichasVisibles, graficas, paletasTecnicas) : [])];
  const campoGrafica = id => ({ trabajadores: 'trabajador', tipos: 'tipo', fichas: 'ficha', localidades: 'localidad', semanas: 'semana', tecnicas_cajas: 'especie', tecnicas_jobones: 'especie' })[id];
  const elegidas = seleccion.clave === clave && !pendiente ? seleccion.ids : [];
  const ids = new Set(elegidas);
  const paginas = Math.max(1, Math.ceil(filas.length / 10));
  const actual = Math.min(pagina, paginas);
  const visibles = filas.slice((actual - 1) * 10, actual * 10);

  function editarConsulta(cambios) { editar(valor => ({ ...valor, ...cambios })); avisarFormulario(''); }
  function consultar(event) {
    event.preventDefault();
    try {
      aplicar(validarConsultaVisitas(borrador)); actualizar(valor => valor + 1);
      seleccionar({ clave: '', ids: [] }); filtrar({ ...FILTROS_REPORTE_VISITAS }); cambiarPagina(1); avisarFormulario('');
    } catch (error) { avisarFormulario(error.message); }
  }
  function cambiarFiltro(campo, valor) {
    filtrar(antes => ({ ...antes, [campo]: valor })); seleccionar({ clave, ids: [] }); cambiarPagina(1);
  }
  function alternar(id, marcado) {
    const nuevos = new Set(elegidas);
    if (marcado) nuevos.add(id); else nuevos.delete(id);
    seleccionar({ clave, ids: [...nuevos] });
  }
  function seleccionarPagina(marcado) {
    const nuevos = new Set(elegidas); visibles.forEach(fila => marcado ? nuevos.add(fila.id) : nuevos.delete(fila.id));
    seleccionar({ clave, ids: [...nuevos] });
  }

  return <section className="coordinator-report" aria-label={rol === 4 ? "Reportes del trabajador" : "Reportes del coordinador"}>
    <header className="coordinator-report-heading">
      <div><p className="coordinator-eyebrow">{rol === 4 ? "Trabajo de campo" : "Coordinación de campo"}</p><h2>{rol === 4 ? "Mis visitas y fichas" : "Reportes de visitas"}</h2>
        <p>{rol === 4 ? "Consulta tus visitas y prepara un reporte de tu trabajo en campo." : "Consulta el trabajo de tu equipo y prepara un reporte con las visitas que necesitas."}</p></div>
      <span className="coordinator-report-tag">Excel y PDF</span>
    </header>

    <form className="km-panel coordinator-query km-report-panel" onSubmit={consultar}>
      <fieldset className="coordinator-source"><legend>1. Elige qué consultar</legend>
        <button type="button" aria-pressed={borrador.fuente === 'actividad'} onClick={() => editarConsulta({ fuente: 'actividad', todoHistorial: false })}><strong>{rol === 4 ? 'Mi actividad de campo' : 'Actividad de coordinación'}</strong><span>Visitas, cobertura y detalle técnico disponible</span></button>
        {(rol === 4 ? [['agenda', 'Mi calendario', 'Mis visitas con fecha programada'], ['asignaciones', 'Mis asignaciones vigentes', 'Incluye las pendientes de programar']] : [['agenda', 'Agenda del equipo', 'Visitas con fecha programada'], ['historial', 'Historial de un meliponario', 'Asignaciones y estado de sus fichas']]).map(([fuente, nombre, descripcion]) =>
          <button type="button" key={fuente} aria-pressed={borrador.fuente === fuente} onClick={() => editarConsulta({ fuente, todoHistorial: fuente !== 'agenda' })}>
            <strong>{nombre}</strong><span>{descripcion}</span>
          </button>)}
      </fieldset>
      {borrador.fuente === 'historial' && <div className="coordinator-history-choice">
        <label>Meliponario
          <select value={borrador.meliponario} required disabled={!opcionesMeliponarios?.filas} onChange={event => editarConsulta({ meliponario: event.target.value })}>
            <option value="">Elige un meliponario</option>
            {opcionesMeliponarios?.filas?.map(meliponario => <option key={meliponario.id} value={meliponario.id}>{meliponario.nombre}{meliponario.localidad ? ' · ' + meliponario.localidad : ''}</option>)}
          </select>
        </label>
        {!opcionesMeliponarios && <p role="status">Consultando los meliponarios de tu coordinación.</p>}
        {opcionesMeliponarios?.error && <p role="alert">{opcionesMeliponarios.error} <button type="button" className="km-button" onClick={() => actualizarCatalogo(valor => valor + 1)}>Actualizar lista</button></p>}
        {opcionesMeliponarios?.filas?.length === 0 && <p>No hay meliponarios consultables para tu cuenta.</p>}
        <label className="coordinator-checkbox"><input type="checkbox" checked={borrador.todoHistorial} onChange={event => editarConsulta({ todoHistorial: event.target.checked })}/> Todo el historial disponible</label>
      </div>}
      {borrador.fuente === 'asignaciones' && <div className="coordinator-history-choice">
        <p>Solo tus asignaciones vigentes. El calendario permite consultar otras visitas que tengan fecha programada.</p>
        <label className="coordinator-checkbox"><input type="checkbox" checked={borrador.todoHistorial} onChange={event => editarConsulta({ todoHistorial: event.target.checked })}/> Todas mis asignaciones vigentes</label>
      </div>}
      {(['agenda', 'actividad'].includes(borrador.fuente) || !borrador.todoHistorial) && <fieldset className="coordinator-period">
        <legend>2. Define el período{borrador.fuente === 'agenda' ? ' programado' : borrador.fuente === 'actividad' ? ' de actividad' : ' de asignación'}</legend>
        <div className="coordinator-presets">{[['semana', 'Esta semana'], ['semanaAnterior', 'Semana anterior'], ['mes', 'Este mes'], ['anterior', 'Mes anterior'], ['anio', 'Este año'], ['30dias', 'Últimos 30 días']].map(([valor, nombre]) =>
          <button className={boton} key={valor} type="button" onClick={() => editarConsulta(periodoVisitas(valor))}>{nombre}</button>)}
        </div>
        <div className="coordinator-dates"><label>Desde<input type="date" required value={borrador.inicio} onChange={event => editarConsulta({ inicio: event.target.value })}/></label>
          <label>Hasta<input type="date" required value={borrador.fin} min={borrador.inicio} onChange={event => editarConsulta({ fin: event.target.value })}/></label>
        </div>
      </fieldset>}
      <div className="coordinator-query-footer"><p>{borrador.fuente === 'actividad' ? 'Visitas programadas en el período y contexto actual de la cuenta. Para el trabajador también incluye vigentes sin programar asignadas en ese período.' : borrador.fuente === 'agenda' ? 'Consulta hasta un año. Para incluir pendientes sin fecha, elige actividad de campo o asignaciones vigentes.' : borrador.todoHistorial ? 'Se incluyen todos los registros disponibles de esta consulta. Desmarca la casilla para elegir un período de asignación.' : 'Las fechas del período corresponden a la asignación de la visita.'}</p>
        <button className={primario} type="submit" disabled={borrador.fuente === 'historial' && !opcionesMeliponarios?.filas?.length}>Consultar visitas</button></div>
      {errorFormulario && <p className="coordinator-alert" role="alert">{errorFormulario}</p>}
    </form>

    {pendiente ? <p role="status" className="coordinator-notice">Aplica la consulta para ver los resultados de esta selección.</p>
      : respuesta?.error ? <div role="alert" className="coordinator-alert"><p>{respuesta.error}</p><button className={boton} onClick={() => actualizar(valor => valor + 1)}>Volver a consultar</button></div>
        : !datos ? <p role="status" className="coordinator-notice">Consultando todas las visitas del período.</p>
          : <>
            <section className="km-panel coordinator-filters km-report-panel" aria-label="Filtros del reporte">
              <div className="coordinator-section-heading"><h3>3. Filtra los resultados</h3><button className="km-button" type="button" onClick={() => { filtrar({ ...FILTROS_REPORTE_VISITAS }); seleccionar({ clave, ids: [] }); cambiarPagina(1); }}>Limpiar filtros</button></div>
              <div className="coordinator-filter-grid">
                {[...(rol === 4 ? [] : [['trabajador', 'Trabajador', opciones.trabajadores]]), ['localidad', 'Localidad', opciones.localidades], ['tipo', 'Tipo de visita', opciones.tipos], ['asignacion', 'Estado de asignación', opciones.asignaciones], ['ficha', 'Estado de ficha', opciones.fichas]].map(([campo, titulo, lista]) =>
                  <label key={campo}>{titulo}<select value={filtros[campo]} onChange={event => cambiarFiltro(campo, event.target.value)}><option value="">Todos</option>{lista.map(opcion => <option key={opcion.id} value={opcion.id}>{opcion.nombre}</option>)}</select></label>)}
                {rol === 4 && <label>Programación<select value={filtros.programacion} onChange={event => cambiarFiltro('programacion', event.target.value)}><option value="">Todas</option><option value="sin_fecha">Sin fecha programada</option><option value="con_fecha">Con fecha programada</option></select></label>}
                <label>Semana programada<select value={filtros.semana} onChange={event => cambiarFiltro('semana', event.target.value)}><option value="">Todas las semanas</option>{sinFiltrar.semanas.map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}</select></label>
                {datos.fichas?.length > 0 && <label>Especie observada<select value={filtros.especie} onChange={event => cambiarFiltro('especie', event.target.value)}><option value="">Todas las especies</option>{[...new Map(datos.fichas.flatMap(f => f.especies).map(e => [e.id, e])).values()].map(e => <option key={e.id} value={e.id}>{e.nombre}</option>)}</select></label>}
                <label>Buscar visita<input type="search" placeholder={rol === 4 ? "Meliponario o localidad" : "Meliponario, localidad o trabajador"} value={filtros.busqueda} onChange={event => cambiarFiltro('busqueda', event.target.value)}/></label>
              </div>
            </section>
            <div className="coordinator-result-line"><p><strong>{numero(filas.length)} {singularPlural(filas.length, 'visita')}</strong> de {numero(datos.filas.length)} {singularPlural(datos.filas.length, 'consultada')} · {consulta.todoHistorial ? consulta.fuente === 'asignaciones' ? 'Todas las asignaciones vigentes' : 'Todo el historial' : fechaVisible(consulta.inicio) + ' al ' + fechaVisible(consulta.fin)}</p>
              <span>Consulta: {instanteVisible(datos.fechaConsulta)}</span></div>
            <Indicadores resumen={resumen}/>
            {datos.contexto && <ContextoActividad contexto={datos.contexto} rol={rol}/>}
            <p className="coordinator-state-note">Las fichas muestran su estado al consultar; estos totales no indican cuántas visitas se realizaron o se aprobaron durante el período.</p>
            <div className="coordinator-charts">{paneles.map(grafica => <ResearchChart key={grafica.id} grafica={grafica}
              elegido={filtros[campoGrafica(grafica.id)]}
              elegir={valor => cambiarFiltro(campoGrafica(grafica.id), valor)}
              cambiarTipo={tipo => configurarGraficas(antes => ({ ...antes, [grafica.id]: tipo }))}/>)}</div>
            <section className="km-panel coordinator-table-card" aria-label="Visitas del reporte">
              <div className="coordinator-section-heading"><div><h3>Detalle de visitas</h3><p>Una fila por visita. Selecciona las que quieras incluir en tu reporte.</p></div>
                <button className={primario} type="button" disabled={!filas.length && !datos.contexto} onClick={() => abrirVistaPrevia({ datos, filtros: { ...filtros }, seleccion: [...elegidas], graficas: { ...graficas } })}>{elegidas.length ? `Generar reporte de ${numero(elegidas.length)}` : 'Generar reporte'}</button></div>
              <div className="coordinator-selection"><span>{numero(elegidas.length)} seleccionadas</span><button type="button" className="km-button" disabled={!filas.length} onClick={() => seleccionar({ clave, ids: filas.map(fila => fila.id) })}>Seleccionar todos los resultados filtrados</button>
                {elegidas.length > 0 && <button type="button" className="km-button" onClick={() => seleccionar({ clave, ids: [] })}>Quitar selección</button>}</div>
              {!filas.length ? <p className="coordinator-empty">No hay visitas con estos criterios. Prueba con otro período o limpia los filtros.</p> : <>
                <div className="coordinator-table-scroll km-report-table" tabIndex="0" role="region" aria-label="Tabla desplazable de visitas"><table>
                  <caption className="sr-only">{rol === 4 ? "Mis visitas consultadas" : "Visitas consultadas para el reporte del coordinador"}</caption>
                  <thead><tr><th scope="col"><input type="checkbox" aria-label="Seleccionar las visitas de esta página" checked={visibles.length > 0 && visibles.every(fila => ids.has(fila.id))} onChange={event => seleccionarPagina(event.target.checked)}/></th>
                    {columnasReporteVisitas(consulta.fuente, rol).map(columna => <th scope="col" key={columna.id}>{columna.titulo}</th>)}</tr></thead>
                  <tbody>{visibles.map(fila => <tr key={fila.id} data-selected={ids.has(fila.id)}><td><input type="checkbox" checked={ids.has(fila.id)} aria-label={'Seleccionar visita a ' + fila.nombre + ' del ' + fechaVisible(fila.dia)} onChange={event => alternar(fila.id, event.target.checked)}/></td>
                    {valoresVisitaReporte(fila, consulta.fuente, rol).map((valor, i) => i === 0 ? <th scope="row" key={i}>{valor}</th> : <td key={i}>{valor}</td>)}</tr>)}</tbody>
                </table></div>
                <div className="coordinator-pagination"><span>{(actual - 1) * 10 + 1}–{Math.min(actual * 10, filas.length)} de {numero(filas.length)} {singularPlural(filas.length, 'visita')}</span><div><button type="button" className={boton} disabled={actual === 1} onClick={() => cambiarPagina(actual - 1)}>Anterior</button><span>Página {actual} de {paginas}</span><button type="button" className={boton} disabled={actual === paginas} onClick={() => cambiarPagina(actual + 1)}>Siguiente</button></div></div>
              </>}
            </section>
            {datos.contexto && <FichasActividad fichas={fichasVisibles} total={filas.length}/>}
          </>}
    {vistaPrevia && <VistaPrevia contexto={vistaPrevia} cerrar={cerrarVistaPrevia}/>}
  </section>;
}

function Indicadores({ resumen }) {
  return <div className="coordinator-metrics" aria-label="Indicadores de las visitas">
    {indicadoresVisitas(resumen).map(([titulo, total]) => <article key={titulo}><span>{titulo}</span><strong>{numero(total)}</strong><small>En las visitas del alcance elegido</small></article>)}
  </div>;
}

function VistaPrevia({ contexto, cerrar }) {
  const dialogo = useRef(null), ocupado = useRef(false);
  const [alcance, cambiarAlcance] = useState(contexto.seleccion.length ? 'seleccionados' : 'filtrados');
  const [incluirGraficas, incluir] = useState(true);
  const [generado] = useState(() => new Date().toISOString());
  const [formatoActivo, trabajando] = useState('');
  const [error, avisar] = useState('');
  const [mensaje, informar] = useState('');
  const reporte = useMemo(() => crearReporteCoordinador({ ...contexto, alcance, incluirGraficas, ahora: generado }), [contexto, alcance, incluirGraficas, generado]);
  const totalFiltradas = filtrarVisitasReporte(contexto.datos.filas, contexto.filtros).length;
  useEffect(() => {
    const nodo = dialogo.current;
    nodo.showModal();
    const cancelar = event => { event.preventDefault(); if (!ocupado.current) cerrar(); };
    nodo.addEventListener('cancel', cancelar);
    return () => { nodo.removeEventListener('cancel', cancelar); nodo.close(); };
  }, [cerrar]);
  async function descargar(formato) {
    if (ocupado.current) return;
    ocupado.current = true; trabajando(formato); avisar(''); informar('');
    try {
      const { exportarReporteCoordinador } = await import('../../features/visits/exportarReporteCoordinador.mjs');
      await exportarReporteCoordinador(reporte, formato, () => apis[reporte.rol].autorizar(reporte.actor));
      informar('El archivo está listo. Revisa las descargas de tu navegador.');
    } catch (fallo) { avisar(fallo.message || 'No se pudo preparar el archivo. Vuelve a intentar.'); }
    finally { ocupado.current = false; trabajando(''); }
  }
  return <dialog ref={dialogo} className="coordinator-preview km-dialog km-report-export" aria-labelledby="coordinator-preview-title" aria-describedby="coordinator-preview-description">
    <header><div><p className="coordinator-eyebrow">Vista previa del reporte</p><h2 id="coordinator-preview-title">{reporte.rol === 4 ? "Mis visitas" : "Visitas de tu equipo"}</h2></div><button type="button" className={boton} autoFocus disabled={!!formatoActivo} onClick={cerrar}>Cerrar</button></header>
    <p id="coordinator-preview-description">Elige el alcance. Los totales y las gráficas del archivo se recalculan con estas visitas.</p>
    <fieldset disabled={!!formatoActivo} className="coordinator-export-options"><legend>¿Qué visitas quieres exportar?</legend>
      <label><input type="radio" name="alcance" value="seleccionados" checked={alcance === 'seleccionados'} disabled={!contexto.seleccion.length} onChange={() => { cambiarAlcance('seleccionados'); informar(''); }}/><span>Solo seleccionadas <strong>{numero(contexto.seleccion.length)}</strong></span></label>
      <label><input type="radio" name="alcance" value="filtrados" checked={alcance === 'filtrados'} onChange={() => { cambiarAlcance('filtrados'); informar(''); }}/><span>Todos los resultados filtrados <strong>{numero(totalFiltradas)}</strong></span></label>
      <label className="coordinator-checkbox"><input type="checkbox" checked={incluirGraficas} onChange={event => incluir(event.target.checked)}/> Incluir las gráficas con el diseño elegido</label>
    </fieldset>
    <Indicadores resumen={reporte.resumen}/>
    {reporte.contexto && <p className="coordinator-state-note">La descarga incluye el contexto actual de la cuenta en una sección aparte y {reporte.fichas.length} {singularPlural(reporte.fichas.length, 'ficha')} con detalle consultable de {reporte.filas.length} {singularPlural(reporte.filas.length, 'visita elegida', 'visitas elegidas')}.</p>}
    <dl className="coordinator-preview-criteria">{reporte.criterios.filter(([nombre]) => ['Tipo de consulta', 'Período', 'Meliponario', 'Trabajador', 'Ficha técnica'].includes(nombre)).map(([nombre, valor]) => <div key={nombre}><dt>{nombre}</dt><dd>{valor}</dd></div>)}</dl>
    <p className="coordinator-state-note">{reporte.nota}</p>
    <ReportDownloadButtons activo={formatoActivo} descargar={descargar}/>
    {formatoActivo && <p role="status" className="km-report-state">Preparando el archivo y comprobando tu sesión.</p>}
    {mensaje && <p role="status" className="coordinator-notice km-report-state">{mensaje}</p>}
    {error && <p role="alert" className="coordinator-alert km-report-state">{error}</p>}
  </dialog>;
}
import ReportDownloadButtons from '../../components/ReportDownloadButtons';
