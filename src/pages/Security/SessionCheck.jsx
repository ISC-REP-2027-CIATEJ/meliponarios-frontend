import AccessState from '../../components/AccessState';
import { KaabMapBrand } from '../../components/ClientNavigation';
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
  return <><header className="km-container mt-4"><KaabMapBrand link={false}/></header>
    <AccessState ready={Boolean(error)} error={error} section="Acceso a KaabMap">
    {error?.code !== 'ACCOUNT_INACTIVE' && <button className="km-button km-button--primary" disabled={busy} onClick={onRetry}>Volver a comprobar sesión</button>}
    <button className="km-button" disabled={busy} onClick={cerrar}>{busy ? 'Cerrando sesión…' : 'Cerrar sesión'}</button>
    {fallo && <p className="km-mfa-error" role="alert">{fallo}</p>}
  </AccessState></>;
}
