import AuthLayout from '../../components/AuthLayout';
import { useState } from 'react';
import './MfaPage.css';

export default function SessionCheck({ error, onRetry, onLogout }) {
  const [busy, setBusy] = useState(false);
  const [fallo, setFallo] = useState('');
  async function cerrar() {
    setBusy(true); setFallo('');
    try { await onLogout(); }
    catch (err) { setFallo(err.message); }
    finally { setBusy(false); }
  }
  return <AuthLayout><section className="km-panel km-auth-card km-mfa">
    <h1 id="access-title" className="km-page-title">{error ? 'Revisa tu sesión' : 'Preparando tu acceso'}</h1>
    <p className="km-mfa-intro" role={error ? 'alert' : 'status'}>{error || 'Estamos comprobando la seguridad y los permisos de tu cuenta…'}</p>
    {error && <div className="km-mfa-actions"><button className="km-button km-button--primary" disabled={busy} onClick={onRetry}>Volver a comprobar sesión</button>
      <button className="km-button" disabled={busy} onClick={cerrar}>{busy ? 'Cerrando sesión…' : 'Cerrar sesión y volver al acceso'}</button></div>}
    {fallo && <p className="km-mfa-error" role="alert">{fallo}</p>}
  </section></AuthLayout>;
}
