import { useEffect, useState } from 'react';
import AccessState from '../../components/AccessState';
import { OwnerHeader } from '../../components/ClientNavigation';
import WorkspaceHeader from '../../components/WorkspaceHeader';
import { isAdminUser } from '../../features/adminUsers/adminUsersModel.mjs';
import { ADMIN_MANUAL_ROUTE, MANUAL_ARCHIVO, manualPublicado } from '../../features/adminManual/manualUsuario.mjs';

const url = import.meta.env.BASE_URL + 'documentos/' + MANUAL_ARCHIVO;

function Manual() {
  const [publicado, setPublicado] = useState(null);
  useEffect(() => {
    const control = new AbortController();
    void manualPublicado(url, control.signal).then(disponible => {
      if (!control.signal.aborted) setPublicado(disponible);
    });
    return () => control.abort();
  }, []);

  return <main className="km-container km-workspace">
    <WorkspaceHeader title="Manual de usuario"/>
    <article className="km-panel km-inset max-w-2xl" aria-labelledby="manual-web">
      <h2 id="manual-web" className="text-lg font-bold">Manual general de KaabMap</h2>
      <p className="mt-2 text-sm text-muted">Guía de la plataforma web para visitantes y todos los roles con cuenta.</p>
      {publicado ? <div className="km-work-actions mt-4">
        <a className="km-button km-button--primary" href={url} target="_blank" rel="noopener">Ver manual</a>
        <a className="km-button" href={url} download={MANUAL_ARCHIVO}>Descargar PDF</a>
      </div> : <p className="mt-4 text-sm font-semibold" role="status">
        {publicado === null ? 'Comprobando disponibilidad…' : 'Manual pendiente de publicación'}
      </p>}
    </article>
  </main>;
}

export default function AdminManualPage({ user, sessionReady, onLogout }) {
  return <div className="km-with-nav">
    <OwnerHeader user={user} current={ADMIN_MANUAL_ROUTE} sessionReady={sessionReady} onLogout={onLogout}/>
    {sessionReady && isAdminUser(user) && !user.mfaRequired ? <Manual key={user.id}/>
      : <AccessState user={user} ready={sessionReady} section="Manual de usuario"
          required="Esta vista requiere una cuenta de administrador general."/>}
  </div>;
}
