import { useState } from 'react';
import { OwnerHeader } from '../../components/ClientNavigation';
import { puedeAbrirReportes, rutaReportes } from '../../features/reports/reportRoutes.mjs';
import CoordinatorVisitReport from '../VisitAgenda/CoordinatorVisitReport';
import WorkerVisitReport from './WorkerVisitReport';
import ResearchDashboardPage from '../Research/ResearchDashboardPage';
import AuditPage from '../Audit/AuditPage';
import '../FieldReviews/FieldReviewsPage.css';

export default function ReportsPage({ user, sessionReady, onLogout, route }) {
  const [version, actualizar] = useState(0);
  const permitido = sessionReady && puedeAbrirReportes(user, route);
  const rol = Number(user?.roleId);
  if (permitido && rol === 1) return <AuditPage user={user} sessionReady={sessionReady} onLogout={onLogout}/>;
  if (permitido && rol === 2) return <ResearchDashboardPage user={user} sessionReady={sessionReady} onLogout={onLogout} route={route} reportes/>;
  return <div className="field-review km-with-nav">
    <OwnerHeader user={user} sessionReady={sessionReady} onLogout={onLogout} current="reportes"/>
    <main className="km-container km-workspace">
      {!sessionReady ? <p role="status">Comprobando la cuenta de reportes.</p> : !permitido ? <section className="km-panel km-inset">
        <h1 className="km-page-title">Reportes</h1><p className="my-4">Este espacio requiere la cuenta correspondiente al reporte que quieres consultar.</p>
        <a className="km-button km-button--primary" href={rutaReportes(user) ? '#' + rutaReportes(user) : user ? '#explorar' : '#login'}>{rutaReportes(user) ? 'Ir a mis reportes' : user ? 'Volver al inicio' : 'Iniciar sesión'}</a>
      </section> : <>
        <header className="km-work-banner km-page-heading km-report-heading"><div><h1 className="km-page-title">{rol === 4 ? 'Mis reportes de campo' : 'Reportes de coordinación'}</h1><p className="mt-3 text-muted">Consulta y descarga la información autorizada para tu trabajo.</p></div>
          <button className="km-button" onClick={() => actualizar(v => v + 1)}>Actualizar consulta</button></header>
        {rol === 4 ? <WorkerVisitReport user={user} version={version}/> : <CoordinatorVisitReport user={user} version={version}/>}
      </>}
    </main>
  </div>;
}
