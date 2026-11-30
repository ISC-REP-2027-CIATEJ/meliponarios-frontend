import { fechaVisible } from '../../features/visits/fechasVisita.mjs';
import { etiquetaVisita } from '../../features/visits/reporteCoordinadorModel.mjs';

const numero = n => n === null ? 'Sin dato' : new Intl.NumberFormat('es-MX').format(n);
const etapas = { primera_visita_pendiente: 'Primera visita pendiente', captura_tecnica: 'Captura técnica', revision_tecnica: 'Revisión técnica', correccion_solicitada: 'Corrección solicitada', verificado: 'Verificado técnicamente' };
export function ContextoActividad({ contexto: c, rol }) {
  const indicadores = [['Zonas activas', c.zonas.length], ['Asignaciones vigentes', c.asignacionesActivas], ['Vigentes sin programar', c.sinProgramarActuales],
    ['Solicitudes básicas pendientes', c.solicitudesPendientes], ['Solicitudes básicas aprobadas en bandeja', c.solicitudesAprobadas],
    ...(rol === 3 ? [['Equipos activos', c.grupos.length], ['Trabajadores en equipos', c.trabajadores], ['Meliponarios en agenda', c.agenda.length], ['Primera visita pendiente', c.agenda.filter(a => a.etapa === 'primera_visita_pendiente').length], ['Verificados técnicamente', c.agenda.filter(a => a.verificado).length], ['Fichas en bandeja de revisión', c.fichasEnBandeja]] : [])];
  return <section className="km-panel activity-context">
    <div className="coordinator-section-heading"><div><h3>Cobertura y pendientes actuales</h3><p>Situación actual de tu cuenta. Estos datos son independientes del período y de los filtros de visitas.</p></div></div>
    <p className="coordinator-state-note">Zonas: {c.zonas.map(z => z.nombre).join(' · ') || 'Sin zonas consultables'}</p>
    <dl className="activity-context-metrics">{indicadores.map(([nombre, total]) => <div key={nombre}><dt>{nombre}</dt><dd>{numero(total)}</dd></div>)}</dl>
    {!!c.grupos.length && <details className="activity-detail"><summary>Ver equipos y trabajadores</summary>
      <div className="coordinator-table-scroll" role="region" aria-label="Equipos y trabajadores actuales" tabIndex={0}>
        <table className="activity-table activity-table--teams"><colgroup><col/><col/><col/></colgroup>
          <thead><tr><th scope="col">Equipo</th><th scope="col">Zona</th><th scope="col">Trabajadores</th></tr></thead>
          <tbody>{c.grupos.map((g, i) => <tr key={i}><th scope="row">{g.nombre}</th><td>{g.zona}</td><td>{g.trabajadores.join(', ') || 'Sin integrantes consultables'}</td></tr>)}</tbody>
        </table>
      </div></details>}
    {!!c.agenda.length && <details className="activity-detail"><summary>Ver agenda territorial y etapas</summary>
      <div className="coordinator-table-scroll" role="region" aria-label="Agenda territorial y etapas técnicas" tabIndex={0}>
        <table className="activity-table activity-table--agenda"><colgroup><col/><col/><col/><col/></colgroup>
          <thead><tr><th scope="col">Meliponario</th><th scope="col">Localidad</th><th scope="col">Zona</th><th scope="col">Etapa técnica</th></tr></thead>
          <tbody>{c.agenda.map((a, i) => <tr key={i}><th scope="row">{a.nombre}</th><td>{a.localidad}</td><td>{a.zona}</td><td>{etapas[a.etapa] || etiquetaVisita(a.etapa)}</td></tr>)}</tbody>
        </table>
      </div></details>}
  </section>;
}
export function FichasActividad({ fichas, total }) {
  return <section className="km-panel activity-context">
    <div className="coordinator-section-heading"><div><h3>Detalle técnico de las visitas</h3><p>{fichas.length} fichas con detalle consultable de {total} visitas del alcance.</p></div></div>
    <p className="coordinator-state-note">Las consultas disponibles pueden omitir fichas anteriores o no autorizadas. La ausencia de detalle aquí no significa que una visita no tenga ficha. Los conteos describen observaciones por visita.</p>
    {fichas.map(f => <details className="activity-detail" key={f.asignacionId}><summary>{f.nombre} · {fechaVisible(f.fecha)} · {etiquetaVisita(f.estado)}</summary>
      <div className="activity-species">{f.especies.map(e => <div key={e.id}><strong>{e.nombre}</strong><i>{e.cientifico}</i><span>{numero(e.cajas)} cajas · {numero(e.jobones)} jobones</span></div>)}{!f.especies.length && <p>Sin especies registradas en esta ficha.</p>}</div>
      <dl className="activity-answers">{f.respuestas.map(([p, r], i) => <div key={i}><dt>{p}</dt><dd>{r}</dd></div>)}</dl>
    </details>)}
  </section>;
}
