import { useEffect, useMemo, useRef, useState } from 'react';
import { OwnerHeader } from '../../components/ClientNavigation';
import { supabase, comprobarConfiguracion } from '../../lib/supabase';
import { crearAuditoriaApi } from '../../features/audit/auditApi.mjs';
import { ACCIONES_AUDITORIA, cambiosEvento, nombreAccion, nombreEntidad, nombreLegible, nombreRol,
  periodoAuditoria, validarFiltrosAuditoria, valorCambio } from '../../features/audit/auditModel.mjs';
import { fechaValida, fechaVisible, hoyMexico, instanteVisible } from '../../features/visits/fechasVisita.mjs';
import './AuditPage.css';

const apiReal = crearAuditoriaApi(supabase);
const boton = 'km-button', primario = 'km-button km-button--primary';
const numero = valor => new Intl.NumberFormat('es-MX').format(valor);
const inicial = () => {
  const hoy = hoyMexico();
  return { modo: 'mes', referencia: hoy, mes: hoy.slice(0, 7), ano: hoy.slice(0, 4),
    ...periodoAuditoria('mes', hoy), tabla: '', actorId: '', accion: '' };
};

export default function AuditPage({ user, sessionReady, onLogout }) {
  return <div className="field-review km-with-nav audit-page">
    <OwnerHeader user={user} sessionReady={sessionReady} onLogout={onLogout} current="reportes"/>
    <main className="km-container km-workspace">
      {!sessionReady ? <p role="status">Comprobando el acceso a auditoría…</p>
        : Number(user?.roleId) !== 1 ? <section className="km-panel km-inset">
          <h1 className="km-page-title">Auditoría</h1><p>Entra con una cuenta de administrador general para consultar esta bitácora.</p>
          <a className={primario} href={user ? '#explorar' : '#login'}>{user ? 'Volver al inicio' : 'Iniciar sesión'}</a>
        </section> : <AuditPanel key={user.id} usuario={user.id}/>}
    </main>
  </div>;
}

export function AuditPanel({ usuario, api = apiReal }) {
  const [borrador, editar] = useState(inicial);
  const [consulta, aplicar] = useState(() => validarFiltrosAuditoria(inicial()));
  const [revision, actualizar] = useState(0);
  const [cursores, guardarCursores] = useState([null]);
  const [pagina, irPagina] = useState(0);
  const [resultado, guardarResultado] = useState(null);
  const [catalogo, guardarCatalogo] = useState(null);
  const [revisionPersonas, recargarPersonas] = useState(0);
  const [conocidos, guardarConocidos] = useState({ tablas: [], actores: [], acciones: [] });
  const [errorFormulario, avisarFormulario] = useState('');
  const [formatoActivo, trabajando] = useState('');
  const [reporte, guardarReporte] = useState(null);
  const [errorExportacion, avisarExportacion] = useState('');
  const [diagnosticoExportacion, guardarDiagnostico] = useState(null);
  const [mensaje, informar] = useState('');
  const exportacion = useRef(null);
  const ocupado = useRef(false);
  const cursor = cursores[pagina] ?? null;
  const clave = JSON.stringify([usuario, consulta, cursor, revision]);

  useEffect(() => () => { exportacion.current?.abort(); }, []);
  useEffect(() => {
    const control = new AbortController();
    Promise.resolve().then(() => {
      if (api === apiReal) comprobarConfiguracion();
      return api.consultar(usuario, consulta, { antesDeId: cursor, signal: control.signal });
    }).then(datos => {
      if (control.signal.aborted) return;
      guardarResultado({ clave, datos });
      guardarConocidos(antes => ({
        tablas: [...new Set([...antes.tablas, ...datos.eventos.map(evento => evento.tabla)])],
        acciones: [...new Set([...antes.acciones, ...datos.eventos.map(evento => evento.accion)])],
        actores: [...new Map([...antes.actores, ...datos.eventos.filter(evento => evento.actor_id)
          .map(evento => ({ id: evento.actor_id, nombre: evento.actor_nombre, rol: evento.actor_rol_id, historico: true }))]
          .map(actor => [actor.id, actor])).values()],
      }));
    }).catch(error => {
      if (!control.signal.aborted) guardarResultado({ clave, error: error.message || 'No se pudo consultar la bitácora.' });
    });
    return () => control.abort();
  }, [api, usuario, consulta, cursor, clave]);

  useEffect(() => {
    const control = new AbortController();
    Promise.resolve().then(() => {
      if (api === apiReal) comprobarConfiguracion();
      return api.personas(usuario, { signal: control.signal });
    }).then(personas => {
      if (!control.signal.aborted) guardarCatalogo({ personas });
    }).catch(error => {
      if (!control.signal.aborted) guardarCatalogo({ personas: [], error: error.message || 'No se pudo cargar la lista de personas.' });
    });
    return () => control.abort();
  }, [api, usuario, revisionPersonas]);

  let consultaBorrador = null;
  try { consultaBorrador = validarFiltrosAuditoria(borrador); } catch { /* El formulario explica las fechas pendientes. */ }
  const pendiente = !consultaBorrador || JSON.stringify(consultaBorrador) !== JSON.stringify(consulta);
  const respuesta = resultado?.clave === clave ? resultado : null;
  const datos = !pendiente ? respuesta?.datos : null;
  const personas = useMemo(() => [...new Map([...conocidos.actores, ...(catalogo?.personas || [])]
    .map(persona => [persona.id, persona])).values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')), [conocidos, catalogo]);
  const tipos = [...conocidos.tablas].sort((a, b) => nombreEntidad(a).localeCompare(nombreEntidad(b), 'es'));
  const acciones = [...new Set([...Object.keys(ACCIONES_AUDITORIA), ...conocidos.acciones])];

  function limpiarExportacion() {
    exportacion.current?.abort(); ocupado.current = false;
    trabajando(''); guardarReporte(null); avisarExportacion(''); guardarDiagnostico(null); informar('');
  }
  function editarFiltros(cambios) {
    limpiarExportacion(); editar(antes => ({ ...antes, ...cambios })); avisarFormulario('');
  }
  function cambiarModo(modo) {
    if (modo === 'personalizado') editarFiltros({ modo });
    else {
      const referencia = fechaValida(borrador.referencia) ? borrador.referencia : hoyMexico();
      editarFiltros({ modo, referencia, mes: referencia.slice(0, 7), ano: referencia.slice(0, 4),
        ...periodoAuditoria(modo, referencia) });
    }
  }
  function cambiarReferencia(referencia, campos = {}) {
    let rango = {};
    try { rango = periodoAuditoria(borrador.modo, referencia); } catch { rango = { inicio: '', fin: '' }; }
    editarFiltros({ referencia, ...rango, ...campos });
  }
  function consultar(event) {
    event.preventDefault();
    try {
      const filtros = validarFiltrosAuditoria(borrador);
      limpiarExportacion(); aplicar(filtros); guardarCursores([null]); irPagina(0);
      actualizar(valor => valor + 1); avisarFormulario('');
    } catch (error) { avisarFormulario(error.message); }
  }
  function cambiarPagina(siguiente) {
    if (siguiente) guardarCursores(antes => [...antes.slice(0, pagina + 1), datos.siguiente]);
    irPagina(antes => antes + (siguiente ? 1 : -1));
  }
  async function guardarArchivo(datosReporte, control) {
    const { descargarAuditoria } = await import('../../features/audit/exportarAuditoria.mjs');
    await descargarAuditoria(datosReporte, () => api.autorizar(usuario), control.signal);
    if (!control.signal.aborted) informar('Archivo listo. Revisa las descargas de tu navegador.');
  }
  async function preparar(formato) {
    if (ocupado.current || !datos || pendiente) return;
    const control = new AbortController();
    exportacion.current = control; ocupado.current = true; trabajando(formato);
    avisarExportacion(''); guardarDiagnostico(null); informar(''); guardarReporte(null);
    try {
      const exportado = await api.exportar(usuario, consulta, formato, { signal: control.signal });
      const nuevo = { ...exportado, responsableFiltro: personas.find(persona => persona.id === consulta.actorId)?.nombre };
      if (control.signal.aborted) return;
      guardarReporte(nuevo);
      if (!nuevo.truncado) await guardarArchivo(nuevo, control);
    } catch (error) {
      if (!control.signal.aborted) {
        avisarExportacion(error.message || 'No se pudo preparar el reporte.');
        guardarDiagnostico(error.diagnostico || null);
      }
    } finally {
      if (!control.signal.aborted) { ocupado.current = false; trabajando(''); }
    }
  }
  async function descargarPreparado() {
    if (ocupado.current || !reporte || pendiente) return;
    const control = new AbortController();
    exportacion.current = control; ocupado.current = true; trabajando(reporte.formato);
    avisarExportacion(''); guardarDiagnostico(null); informar('');
    try { await guardarArchivo(reporte, control); }
    catch (error) { if (!control.signal.aborted) avisarExportacion(error.message || 'No se pudo descargar el archivo.'); }
    finally { if (!control.signal.aborted) { ocupado.current = false; trabajando(''); } }
  }

  return <section className="audit-panel" aria-label="Bitácora del administrador general">
    <header className="km-work-banner audit-heading">
      <div><p className="audit-eyebrow">Administración general · Reportes</p>
        <h1 className="km-page-title">Auditoría de la plataforma</h1>
        <p>Consulta quién realizó cada acción, cuándo ocurrió y qué información cambió.</p>
      </div><span className="audit-heading-label">Historial de acciones</span>
    </header>
    <form className="km-panel audit-filters" onSubmit={consultar}>
      <div className="audit-section-heading"><div><h2>¿Qué período quieres revisar?</h2><p>Las fechas y horas se muestran en horario de Ciudad de México.</p></div></div>
      <fieldset className="audit-filter-grid" disabled={!!formatoActivo}>
        <legend className="sr-only">Filtros del historial</legend>
        <label>Período<select value={borrador.modo} onChange={event => cambiarModo(event.target.value)}>
          <option value="semana">Semana</option><option value="mes">Mes</option><option value="ano">Año</option><option value="personalizado">Fechas personalizadas</option>
        </select></label>
        {borrador.modo === 'semana' && <label>Semana que incluye<input type="date" required value={borrador.referencia} onChange={event => cambiarReferencia(event.target.value)}/></label>}
        {borrador.modo === 'mes' && <label>Mes<input type="month" required value={borrador.mes} onChange={event => cambiarReferencia(event.target.value ? event.target.value + '-01' : '', { mes: event.target.value })}/></label>}
        {borrador.modo === 'ano' && <label>Año<input type="number" min="1000" max="9998" step="1" required value={borrador.ano}
          onChange={event => cambiarReferencia(/^\d{4}$/.test(event.target.value) ? event.target.value + '-01-01' : '', { ano: event.target.value })}/></label>}
        {borrador.modo === 'personalizado' && <><label>Desde<input type="date" required value={borrador.inicio} onChange={event => editarFiltros({ inicio: event.target.value })}/></label>
          <label>Hasta, incluido<input type="date" required min={borrador.inicio || undefined} value={borrador.fin} onChange={event => editarFiltros({ fin: event.target.value })}/></label></>}
        <label>Responsable<select value={borrador.actorId} onChange={event => editarFiltros({ actorId: event.target.value })}>
          <option value="">Todas las personas y el sistema</option>{personas.map(persona =>
            <option key={persona.id} value={persona.id}>{persona.nombre + ' · ' + nombreRol(persona.rol) + (persona.activo === false ? ' (cuenta inactiva)' : '')}</option>)}
        </select></label>
        <label>Acción<select value={borrador.accion} onChange={event => editarFiltros({ accion: event.target.value })}>
          <option value="">Todas las acciones</option>{acciones.map(accion => <option key={accion} value={accion}>{nombreAccion(accion)}</option>)}
        </select></label>
        <label>Tipo de registro<select value={borrador.tabla} aria-describedby="audit-types-note" onChange={event => editarFiltros({ tabla: event.target.value })}>
          <option value="">Todos los tipos</option>{tipos.map(tabla => <option key={tabla} value={tabla}>{nombreEntidad(tabla)}</option>)}
        </select></label>
      </fieldset>
      <p id="audit-types-note" className="audit-help">Los tipos disponibles se amplían con los eventos que vas consultando. “Todos los tipos” incluye el historial completo del período.</p>
      {catalogo?.error && <p className="audit-help">No se pudo completar la lista de responsables. Puedes consultar todas las personas o <button type="button" className="audit-link" onClick={() => { guardarCatalogo(null); recargarPersonas(valor => valor + 1); }}>volver a cargar la lista</button>.</p>}
      <div className="audit-filter-footer"><span>{borrador.inicio && borrador.fin ? fechaVisible(borrador.inicio) + ' al ' + fechaVisible(borrador.fin) : 'Completa las fechas del período.'}</span>
        <div><button type="button" className={boton} disabled={!!formatoActivo} onClick={() => editarFiltros(inicial())}>Restablecer filtros</button>
          <button type="submit" className={primario} disabled={!!formatoActivo}>Consultar historial</button></div>
      </div>
      {errorFormulario && <p role="alert" className="audit-alert">{errorFormulario}</p>}
    </form>
    {pendiente ? <p role="status" className="audit-notice">Tienes filtros sin aplicar. Pulsa “Consultar historial” para obtener los resultados de ese período.</p>
      : !respuesta ? <p role="status" className="audit-notice">Consultando la bitácora y comprobando tu acceso…</p>
        : respuesta.error ? <div role="alert" className="audit-alert"><p>{respuesta.error}</p><button className={boton} onClick={() => actualizar(valor => valor + 1)}>Reintentar consulta</button></div>
          : datos && <>
            <section className="km-panel audit-results" aria-label="Resultados de auditoría" aria-busy={!!formatoActivo}>
              <div className="audit-section-heading"><div><p className="audit-eyebrow">Bitácora consultada</p><h2>Acciones registradas</h2>
                <p>{numero(datos.eventos.length)} eventos en esta página · {fechaVisible(consulta.inicio)} al {fechaVisible(consulta.fin)}</p></div>
                <div className="audit-export-buttons"><button type="button" className={boton} disabled={!!formatoActivo} onClick={() => preparar('pdf')}>Descargar PDF</button>
                  <button type="button" className={primario} disabled={!!formatoActivo} onClick={() => preparar('xlsx')}>Descargar Excel</button></div>
              </div>
              <p className="audit-help">Las descargas incluyen todos los eventos que coinciden con los filtros, hasta {numero(10000)} por archivo.</p>
              {formatoActivo && <p role="status" className="audit-notice">Preparando {formatoActivo === 'xlsx' ? 'Excel' : 'PDF'} con los filtros seleccionados…</p>}
              {errorExportacion && <p role="alert" className="audit-alert">{errorExportacion}</p>}
              {diagnosticoExportacion && <details className="audit-export-summary"><summary>Ver detalle para soporte</summary>
                <p><strong>Código:</strong> {diagnosticoExportacion.codigo}</p>
                <p><strong>Operación:</strong> {diagnosticoExportacion.operacion}</p>
                <p style={{ overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>{diagnosticoExportacion.mensaje}</p>
              </details>}
              {mensaje && <p role="status" className="audit-notice">{mensaje}</p>}
              {reporte && <div className={reporte.truncado ? 'audit-export-summary audit-export-summary--partial' : 'audit-export-summary'}>
                <p><strong>{numero(reporte.incluidos)} eventos incluidos</strong> de {numero(reporte.total)} coincidentes · Generado: {instanteVisible(reporte.generadoEn)}</p>
                {reporte.truncado && <p role="alert">Se alcanzó el límite de {numero(reporte.maximo)}. Este archivo es parcial. Reduce el período o los filtros para obtener los eventos restantes.</p>}
                <button type="button" className={boton} disabled={!!formatoActivo} onClick={descargarPreparado}>
                  {reporte.truncado ? 'Descargar los ' + numero(reporte.incluidos) + ' eventos incluidos' : 'Volver a descargar este archivo'}
                </button>
              </div>}
              {!datos.eventos.length ? <div className="audit-empty"><h3>No hay eventos con estos filtros</h3><p>Prueba con otro período o consulta todas las personas y acciones.</p></div>
                : <div className="audit-table-scroll" role="region" tabIndex="0" aria-label="Tabla desplazable del historial">
                  <table><caption className="sr-only">Acciones registradas en la bitácora. Abre “Ver cambios” para comparar la información anterior y nueva.</caption>
                    <thead><tr>{['Fecha y hora · CDMX', 'Responsable', 'Acción', 'Registro', 'Origen', 'Detalle'].map(titulo => <th scope="col" key={titulo}>{titulo}</th>)}</tr></thead>
                    <tbody>{datos.eventos.map(evento => <tr key={evento.id}>
                      <td><time dateTime={evento.ocurrido_en}>{instanteVisible(evento.ocurrido_en)}</time><span className="audit-secondary">Evento {evento.id}</span></td>
                      <td><strong>{evento.actor_nombre}</strong><span className="audit-secondary">{evento.actor_rol}</span></td>
                      <td><span className="audit-action">{nombreAccion(evento.accion)}</span></td>
                      <th scope="row"><strong>{evento.registro_etiqueta}</strong><span className="audit-secondary">{nombreEntidad(evento.tabla)}</span></th>
                      <td>{evento.origen ? nombreLegible(evento.origen) : 'Sin origen registrado'}</td>
                      <td><DetalleEvento evento={evento}/></td>
                    </tr>)}</tbody>
                  </table>
                </div>}
              <div className="audit-pagination"><span>Página {numero(pagina + 1)} · hasta 50 eventos por página</span><div>
                <button type="button" className={boton} disabled={pagina === 0 || !!formatoActivo} onClick={() => cambiarPagina(false)}>Anterior</button>
                <button type="button" className={boton} disabled={!datos.siguiente || !!formatoActivo} onClick={() => cambiarPagina(true)}>Siguiente</button>
              </div></div>
            </section>
          </>}
  </section>;
}

function DetalleEvento({ evento }) {
  const cambios = cambiosEvento(evento);
  return <details className="audit-detail"><summary aria-label={'Ver cambios del evento ' + evento.id}>Ver cambios</summary>
    <div className="audit-detail-body"><p>{evento.descripcion || nombreAccion(evento.accion) + ' de ' + evento.registro_etiqueta}</p>
      {cambios.length ? <table><caption className="sr-only">Comparación del evento {evento.id}</caption>
        <thead><tr><th scope="col">Dato</th><th scope="col">Antes</th><th scope="col">Después</th></tr></thead>
        <tbody>{cambios.map((cambio, indice) => <tr key={cambio.campo + ':' + indice}>
          <th scope="row">{cambio.etiqueta}</th><td>{valorCambio(cambio.anterior, cambio.tieneAnterior)}</td>
          <td>{valorCambio(cambio.nuevo, cambio.tieneNuevo)}</td>
        </tr>)}</tbody>
      </table> : <p className="audit-help">Este evento no incluye una comparación de valores.</p>}
    </div>
  </details>;
}
