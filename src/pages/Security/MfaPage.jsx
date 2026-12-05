import { useEffect, useRef, useState } from 'react';
import AuthLayout from '../../components/AuthLayout';
import WorkspaceHeader from '../../components/WorkspaceHeader';
import { OwnerHeader } from '../../components/ClientNavigation';
import { mfaApi } from '../../services/authService';
import { codigoTotpValido } from '../../features/auth/mfaModel.mjs';
import './MfaPage.css';

function Shield({ check = false }) {
  return <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
    <path d="M12 3 4.5 6v5c0 4.6 3.1 7.8 7.5 10 4.4-2.2 7.5-5.4 7.5-10V6L12 3Z"/>
    {check ? <path d="m8 12 2.5 2.5L16 9"/> : <><rect x="9" y="10" width="6" height="6" rx="1"/><path d="M10 10V8a2 2 0 0 1 4 0v2"/></>}
  </svg>;
}

export default function MfaPage({ user, obligatoria = false, onVerified, onLogout, onBack }) {
  const [estado, setEstado] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [factor, setFactor] = useState('');
  const [code, setCode] = useState('');
  const [mostrarClave, setMostrarClave] = useState(false);
  const [qrError, setQrError] = useState(false);
  const [recargando, setRecargando] = useState(0);
  const mounted = useRef(false);
  const pendiente = useRef(false);
  const codigoInput = useRef(null);
  const reinicioDialog = useRef(null);
  const requiere = obligatoria || user?.mfaRequired;
  const admin = Number(user?.roleId) === 1;

  function aplicar(actual) {
    setEstado(actual);
    setFactor(actual.factorId || actual.factores[0]?.id || actual.pendientes[0]?.id || '');
    setCode('');
    setMostrarClave(false);
    setQrError(false);
  }

  useEffect(() => {
    mounted.current = true;
    let vigente = true;
    mfaApi.consultar(user.id).then(actual => {
      if (vigente) aplicar(actual);
    }).catch(err => { if (vigente) setError(err.message); });
    return () => { vigente = false; mounted.current = false; };
  }, [user.id, recargando]);

  function volverConsultar() {
    setError(''); setEstado(null); setCode(''); setMostrarClave(false); setQrError(false);
    setRecargando(n => n + 1);
  }

  async function ejecutar(accion) {
    if (pendiente.current) return;
    pendiente.current = true;
    setBusy(true);
    setError('');
    try {
      const resultado = await accion();
      if (mounted.current && resultado) aplicar(resultado);
    } catch (err) {
      if (mounted.current) setError(err.message || 'No pudimos completar la operación. Vuelve a consultar el estado.');
    } finally {
      pendiente.current = false;
      if (mounted.current) { setBusy(false); setCode(''); }
    }
  }

  async function verificar(event) {
    event.preventDefault();
    if (!codigoTotpValido(code)) {
      setError('Escribe los seis dígitos del autenticador.');
      codigoInput.current?.focus();
      return;
    }
    await ejecutar(async () => {
      const resultado = await mfaApi.verificar(user.id, factor, code);
      // Borrar QR y clave de la pantalla antes de consultar perfiles y continuar.
      if (mounted.current) { aplicar(resultado); setCode(''); }
      if (requiere) await onVerified();
      return resultado;
    });
  }

  const fase = estado?.fase;
  const completada = fase === 'activa';
  const conCodigo = ['codigo', 'pendiente', 'vinculando'].includes(fase);
  const opciones = fase === 'pendiente' ? estado.pendientes : estado?.factores ?? [];
  const pendienteReinicio = fase === 'pendiente' || fase === 'vinculando';
  const finalizar = () => ejecutar(async () => { await onVerified(); });

  const Titulo = requiere ? 'h1' : 'h2';
  const contenido = <section className={requiere ? 'km-panel km-auth-card km-mfa' : 'km-panel km-inset km-mfa'} aria-labelledby="access-title" aria-busy={busy}>
      <span className="km-mfa-icon"><Shield check={completada}/></span>
      <Titulo id="access-title" className="km-page-title">{completada ? 'Tu cuenta está protegida' :
        fase === 'codigo' ? 'Verifica tu identidad' : 'Protege tu cuenta'}</Titulo>
      <p className="km-mfa-intro">{completada ? 'La verificación en dos pasos está activa y esta sesión ya fue verificada.' :
        fase === 'codigo' ? 'Abre tu aplicación de autenticación y escribe el código de KaabMap para continuar.' :
          admin ? 'Administración requiere verificación en dos pasos. Vincula una aplicación de autenticación para continuar.' :
            requiere ? 'Tu cuenta tiene la verificación en dos pasos activada. Completa la verificación para continuar.' :
              'Añade un código de tu autenticador al inicio de sesión para proteger el acceso a tu cuenta.'}</p>
      <div className="km-mfa-account"><span>Cuenta</span><strong>{user.email || user.name}</strong></div>

      {!estado && !error && <p role="status" className="km-mfa-notice">Comprobando la seguridad de tu cuenta…</p>}

      {fase === 'inicio' && <div className="km-mfa-stack">
        <ol className="km-mfa-steps">
          <li><strong>Abre un autenticador</strong><span>Usa una aplicación compatible con códigos TOTP, como Google Authenticator o Microsoft Authenticator.</span></li>
          <li><strong>Vincula KaabMap</strong><span>Escanea el QR o escribe la clave que aparecerá al iniciar la vinculación.</span></li>
          <li><strong>Confirma el código</strong><span>Escribe los seis dígitos para activar la verificación.</span></li>
        </ol>
        <button className="km-button km-button--primary" disabled={busy} onClick={() => ejecutar(() => mfaApi.iniciar(user.id))}>{busy ? 'Preparando…' : 'Vincular autenticador'}</button>
      </div>}

      {fase === 'vinculando' && <div className="km-mfa-setup">
        <h2>Vincula KaabMap en tu autenticador</h2>
        {estado.qr && !qrError && <div className="km-mfa-qr"><img src={estado.qr} alt="Código QR para vincular tu cuenta de KaabMap" width="240" height="240" onError={() => setQrError(true)}/></div>}
        {estado.qr && !qrError ? <p>Escanea el QR desde tu aplicación. Si estás usando el mismo teléfono, introduce la clave manual.</p>
          : <p className="km-mfa-notice" role="alert">No pudimos mostrar el QR de esta vinculación. Puedes introducir la clave manual o reiniciar la vinculación pendiente para obtener un nuevo QR.</p>}
        <button type="button" className="km-auth-link" aria-expanded={mostrarClave} onClick={() => setMostrarClave(!mostrarClave)} disabled={busy}>{mostrarClave ? 'Ocultar clave manual' : 'Mostrar clave manual'}</button>
        {mostrarClave && <div className="km-mfa-secret"><span>Clave de vinculación</span><code>{estado.secreto}</code></div>}
        <p className="km-mfa-hint">Guarda la vinculación en tu autenticador antes de continuar. La clave y el QR se ocultarán al salir de esta pantalla.</p>
      </div>}

      {fase === 'pendiente' && <div className="km-mfa-notice">
        <h2>Tienes una vinculación pendiente</h2>
        <p>Si ya guardaste KaabMap en tu autenticador, escribe su código para terminar. Si no guardaste la vinculación, reiníciala para obtener un nuevo QR.</p>
      </div>}

      {conCodigo && <form className="km-mfa-stack" onSubmit={verificar} noValidate>
        {opciones.length > 1 && <label className="km-mfa-label">Autenticador
          <select className="km-field" value={factor} disabled={busy} onChange={event => { setFactor(event.target.value); setCode(''); setError(''); }}>
            {opciones.map((item, index) => <option key={item.id} value={item.id}>{item.nombre || `Autenticador ${index + 1}`}</option>)}
          </select>
        </label>}
        <label className="km-mfa-label" htmlFor="mfa-code">Código de seis dígitos</label>
        <input ref={codigoInput} id="mfa-code" className="km-field km-mfa-code" name="mfa-code" type="text"
          autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} spellCheck={false}
          required value={code} disabled={busy} onChange={event => { setCode(event.target.value.replace(/[^0-9]/g, '')); setError(''); }}
          aria-describedby="mfa-code-help" aria-invalid={Boolean(error)}/>
        <p id="mfa-code-help" className="km-mfa-hint">Usa el código más reciente. Si está por cambiar, espera al siguiente.</p>
        <button type="submit" className="km-button km-button--primary" disabled={busy}>{busy ? 'Verificando…' : fase === 'codigo' ? 'Verificar y continuar' : 'Verificar y activar'}</button>
      </form>}

      {fase === 'otro_metodo' && <p className="km-mfa-notice">Tu cuenta tiene un segundo factor de otro tipo. Esta pantalla verifica códigos de una aplicación TOTP. Contacta con la administración de KaabMap para revisar tu acceso.</p>}

      {completada && <div className="km-mfa-success" role="status"><Shield check/><div><strong>Verificación en dos pasos activa</strong><p>{admin ? 'Es obligatoria para el acceso de administración.' : 'Se te pedirá un código al volver a iniciar sesión.'}</p></div></div>}

      {error && <p className="km-mfa-error" role="alert">{error}</p>}
      <div className="km-mfa-actions">
        {(error || fase === 'otro_metodo' || (completada && requiere)) && <button className="km-button" disabled={busy} onClick={completada && requiere ? finalizar : volverConsultar}>{completada && requiere ? 'Continuar a KaabMap' : 'Volver a consultar estado'}</button>}
        {pendienteReinicio && <button className="km-auth-link" disabled={busy} onClick={() => reinicioDialog.current.showModal()}>Reiniciar vinculación pendiente</button>}
        {!requiere && <button className="km-button" disabled={busy} onClick={onBack}>Volver a KaabMap</button>}
        {requiere && <button className="km-button" disabled={busy} onClick={() => ejecutar(async () => { setEstado(null); setCode(''); await onLogout(); })}>Cerrar sesión</button>}
      </div>
      <details className="km-mfa-help">
        <summary>Perdí acceso a mi autenticador</summary>
        <p>Contacta con la administración de KaabMap. La recuperación requiere verificar tu identidad con la institución. Cambiar tu contraseña no elimina la verificación en dos pasos.</p>
      </details>
      <dialog className="km-mfa-dialog km-panel" ref={reinicioDialog} aria-labelledby="mfa-restart-title">
        <h2 id="mfa-restart-title">¿Reiniciar la vinculación pendiente?</h2>
        <p>{estado?.pendientes.length > 1 ? 'Se eliminará la vinculación pendiente seleccionada. Después podrás completar la otra vinculación pendiente o reiniciarla para obtener un nuevo QR.' : 'La vinculación pendiente seleccionada se sustituirá por un nuevo QR. Elimina de tu autenticador la entrada anterior que no terminaste de activar y guarda la nueva.'}</p>
        <div className="km-mfa-actions"><button className="km-button" onClick={() => reinicioDialog.current.close()}>Conservar vinculación</button>
          <button className="km-button km-button--primary" onClick={() => { reinicioDialog.current.close(); setEstado(null); setMostrarClave(false); void ejecutar(() => mfaApi.reiniciar(user.id, factor)); }}>Reiniciar vinculación</button></div>
      </dialog>
    </section>;
  return requiere ? <AuthLayout>{contenido}</AuthLayout> : <div className="km-with-nav">
    <OwnerHeader user={user} onLogout={onLogout} current="seguridad"/>
    <main className="km-container km-workspace">
      <WorkspaceHeader title="Seguridad de la cuenta" description="Administra la verificación en dos pasos de tu cuenta."/>
      {contenido}
    </main>
  </div>;
}
