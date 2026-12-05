import Icon from '../pages/Explore/Icon';

export default function AccessState({ user, ready, section, required, error, children }) {
  const waiting = !ready;
  const inactive = error?.code === 'ACCOUNT_INACTIVE';
  const title = waiting ? 'Comprobando acceso' : inactive ? 'Cuenta inactiva'
    : error ? 'Revisa tu sesión' : user ? 'Acceso restringido' : 'Inicia sesión';
  const help = waiting ? 'Estamos comprobando tu sesión.'
    : inactive ? 'Contacta con la administración para revisar el estado de tu cuenta.'
      : error?.message || required;
  return <main className="km-container km-workspace">
    <section className="km-panel km-access" aria-label={section}>
      <span className="km-access-icon"><Icon name={waiting ? 'refresh' : user ? 'shield' : 'user'} size={28}/></span>
      <p className="km-access-section">{section}</p>
      <h1 className="km-page-title">{title}</h1>
      <p role={waiting ? 'status' : error ? 'alert' : undefined}>{help}</p>
      {!waiting && <div className="km-work-actions">
        {!user && !error && <a className="km-button km-button--primary" href="#login">Iniciar sesión</a>}
        {!error && <a className="km-button" href="#explorar">Volver a Explorar</a>}
        {children}
      </div>}
    </section>
  </main>;
}
