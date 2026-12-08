import { useEffect, useRef, useState } from 'react';
import { obtenerCuentaAdmin, guardarDatosCuentaAdmin, cambiarCorreoCuentaAdmin, enviarRecuperacionCuentaAdmin, crearCuentaAdmin } from '../../services/adminUsersService';
import { correoCuentaAdmin, datosAltaAdmin, declaracionesCorreo, nuevaCuentaAdmin, perfilCuentaAdmin } from '../../features/adminUsers/adminAccountModel.mjs';
import './AdminAccountDialog.css';

function Declaracion({ checked, disabled, onChange, children }) {
  return <label className="admin-account-declaration"><input type="checkbox" required checked={checked} disabled={disabled} onChange={event => onChange(event.target.checked)}/><span>{children}</span></label>;
}

export default function AdminAccountDialog({ mode, profile, roles, actorId, onClose, onSaved, onPartial, onDenied }) {
  const creating = mode === 'create', own = !creating && profile?.id === actorId;
  const [values, setValues] = useState(nuevaCuentaAdmin);
  const [tab, setTab] = useState('profile');
  const [originalEmail, setOriginalEmail] = useState('');
  const [loading, setLoading] = useState(!creating), [loadError, setLoadError] = useState('');
  const [revision, setRevision] = useState(0), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [confirming, setConfirming] = useState(false), [busy, setBusy] = useState(false), [uncertain, setUncertain] = useState(false);
  const [temporal, setTemporal] = useState(null), [copiado, setCopiado] = useState(false);
  const dialog = useRef(null), enlaceInput = useRef(null), lock = useRef(false), live = useRef(false);

  useEffect(() => {
    live.current = true;
    const element = dialog.current;
    const timer = setTimeout(() => { if (element && !element.open) element.showModal(); }, 0);
    return () => { live.current = false; clearTimeout(timer); if (element?.open) element.close(); };
  }, []);
  useEffect(() => {
    if (creating) return undefined;
    let current = true;
    obtenerCuentaAdmin(profile.id).then(result => {
      if (!current) return;
      const account = result.user;
      setValues(previous => ({ ...previous, nombre: account.nombre, apellidos: account.apellidos, telefono: account.telefono || '', email: account.email || '' }));
      setOriginalEmail(account.email || '');
    }).catch(err => {
      if (!current) return;
      setLoadError(err.message || 'No se pudo cargar la cuenta.');
      if (['ADMIN_ACCESS_DENIED', 'AUTH_REQUIRED'].includes(err.code)) onDenied(err.message);
    }).finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [creating, profile?.id, revision, onDenied]);

  function update(key, value) { setValues(previous => ({ ...previous, [key]: value })); setError(''); }
  function close() { if (!lock.current) { setTemporal(null); onClose(); } }
  function chooseTab(value) {
    if (lock.current) return;
    setTab(value); setConfirming(false); setError(''); setNotice('');
    setValues(previous => ({ ...previous, emailVerified: false }));
  }
  function requestConfirmation(event) {
    event.preventDefault();
    if (lock.current || uncertain || loading || loadError) return;
    try {
      if (creating) datosAltaAdmin(values);
      else if (tab === 'profile') perfilCuentaAdmin(values);
      else {
        if (own) throw new Error('Este formulario administra el acceso de otras cuentas.');
        if (tab === 'email') {
          const email = correoCuentaAdmin(values.email);
          declaracionesCorreo(values);
          if (email === originalEmail.toLowerCase()) throw new Error('Escribe un correo diferente al actual.');
        }
      }
      setError(''); setConfirming(true);
    } catch (err) { setError(err.message); }
  }
  async function save() {
    if (lock.current || uncertain || !confirming) return;
    lock.current = true; setBusy(true); setError(''); setNotice('');
    try {
      let result;
      if (creating) result = await crearCuentaAdmin(values);
      else if (tab === 'profile') result = await guardarDatosCuentaAdmin(profile.id, values);
      else if (tab === 'email') result = await cambiarCorreoCuentaAdmin(profile.id, values.email, values);
      else result = await enviarRecuperacionCuentaAdmin(profile.id, originalEmail);
      if (!live.current) return;
      const enlace = creating ? result.setupLink : null;
      if (enlace) setTemporal({ enlace, alta: creating });
      else if (tab === 'password') setTemporal({ correo: result.email });
      setConfirming(false);
      try { await onSaved({ message: result.message, userId: creating ? result.user.id : profile.id, own, credentials: creating || tab !== 'profile' }); }
      catch { if (live.current) setNotice('La operación se completó. Actualiza la lista al cerrar este diálogo.'); }
      if (live.current && !enlace && tab !== 'password') onClose();
    } catch (err) {
      if (!live.current) return;
      setError(err.message || 'No se pudo confirmar la operación.'); setConfirming(false);
      if (err.code === 'STALE_EMAIL') { setLoading(true); setRevision(n => n + 1); }
      if (err.partial) { setUncertain(true); onPartial(); }
      if (['ADMIN_ACCESS_DENIED', 'AUTH_REQUIRED'].includes(err.code)) onDenied(err.message);
    } finally { lock.current = false; if (live.current) setBusy(false); }
  }
  async function copiar() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Portapapeles no disponible');
      await navigator.clipboard.writeText(temporal.enlace);
      if (live.current) { setCopiado(true); setNotice('Enlace copiado. Compártelo solo por el canal verificado.'); }
    } catch {
      enlaceInput.current?.focus(); enlaceInput.current?.select();
      setNotice('Seleccionamos el enlace. Cópialo con Ctrl+C o con la opción Copiar de tu dispositivo.');
    }
  }
  const title = temporal ? temporal.alta ? 'Cuenta creada' : 'Correo de recuperación solicitado' : creating ? 'Crear cuenta' : 'Editar datos y acceso';
  const disabled = busy || uncertain;
  return <dialog ref={dialog} aria-labelledby="admin-account-title" className="km-dialog km-dialog--edge-to-edge admin-account-dialog"
    onCancel={event => { event.preventDefault(); close(); }}>
    <div className="admin-account-content">
      <header><div><p className="admin-account-eyebrow">Administración de usuarios</p><h2 id="admin-account-title">{title}</h2></div>
        <button type="button" className="km-button" aria-label="Cerrar formulario de cuenta" disabled={busy} onClick={close}>×</button></header>
      {temporal?.correo ? <div className="admin-account-stack">
        <p role="status">Supabase Auth aceptó la solicitud de recuperación para <strong>{temporal.correo}</strong>.</p>
        <div className="admin-account-notice"><p>La persona recibirá un correo con un enlace. Al abrirlo llegará a la página de KaabMap para escribir y confirmar su nueva contraseña.</p>
          <p>La aceptación no confirma la entrega en el buzón. Si no llega, pide revisar correo no deseado y espera unos minutos antes de solicitarlo de nuevo.</p></div>
        <div className="admin-account-actions"><button type="button" className="km-button km-button--primary" onClick={close}>Terminar y cerrar</button></div>
      </div> : temporal ? <div className="admin-account-stack">
        <p role="status">{temporal.alta ? 'La cuenta fue creada con el rol solicitado. Entrega este enlace para que la persona establezca su contraseña.' : 'La persona podrá establecer su nueva contraseña al abrir este enlace.'}</p>
        <div className="admin-account-notice">Se muestra únicamente en este diálogo y es de un solo uso. Compártelo por un canal previamente verificado. No se envió un correo automático.</div>
        <label className="admin-account-label" htmlFor="admin-temporary-link">{temporal.alta ? 'Enlace de configuración de la cuenta' : 'Enlace para restablecer la contraseña'}</label>
        <textarea ref={enlaceInput} id="admin-temporary-link" className="km-field admin-account-link" rows={4} readOnly spellCheck={false} autoComplete="off" value={temporal.enlace}/>
        {notice && <p className="admin-account-notice" role="status">{notice}</p>}
        <div className="admin-account-actions"><button type="button" className="km-button km-button--primary" onClick={copiar}>{copiado ? 'Copiar enlace otra vez' : 'Copiar enlace'}</button><button type="button" className="km-button" onClick={close}>Terminar y cerrar</button></div>
      </div> : <>
        <p className="admin-account-intro">{creating ? 'Registra los datos, el rol y las confirmaciones de la persona. Ella establecerá su contraseña mediante un enlace.' : 'Los datos personales, el correo y la recuperación de acceso se administran por separado.'}</p>
        {!creating && !confirming && <nav aria-label="Datos de la cuenta" className="admin-account-tabs">{[['profile', 'Datos personales'], ['email', 'Correo'], ['password', 'Contraseña']].map(([value, label]) =>
          <button key={value} type="button" aria-pressed={tab === value} className={tab === value ? 'km-button km-button--primary' : 'km-button'} disabled={busy || loading || Boolean(loadError) || own && value !== 'profile'} onClick={() => chooseTab(value)}>{label}</button>)}</nav>}
        {own && <p className="admin-account-note">Aquí puedes editar tus datos personales. Para recuperar tu propia contraseña, cierra sesión y usa ¿Olvidaste tu contraseña? en el inicio de sesión.</p>}
        {loading ? <p role="status" className="admin-account-notice">Consultando los datos de la cuenta…</p>
          : loadError ? <div className="admin-account-error" role="alert"><p>{loadError}</p><button type="button" className="km-button" onClick={() => { setLoadError(''); setLoading(true); setRevision(n => n + 1); }}>Volver a consultar</button></div>
            : confirming ? <div className="admin-account-stack">
              <h3>{creating ? 'Confirmar alta de cuenta' : 'Confirmar actualización'}</h3>
              <p>{creating ? 'Se creará la cuenta de ' + values.nombre.trim() + ' ' + values.apellidos.trim() + ' con el correo ' + values.email.trim() + ' y el rol ' + (roles.find(role => Number(role.id) === Number(values.roleId))?.nombre || '') + '.'
                : tab === 'profile' ? 'Se actualizarán nombre, apellidos y teléfono de la cuenta.'
                  : tab === 'email' ? 'El correo de acceso cambiará a ' + values.email.trim() + '. Confirmaste que verificaste el control de este buzón.'
                    : 'Se enviará un correo de recuperación a ' + originalEmail + '. La persona establecerá su nueva contraseña desde el enlace del correo.'}</p>
              {creating && <p className="admin-account-notice">Se registrarán las confirmaciones del correo y del consentimiento con las versiones indicadas. Al terminar se mostrará el enlace de configuración.</p>}
              <div className="admin-account-actions"><button type="button" className="km-button" disabled={busy} onClick={() => setConfirming(false)}>Volver</button><button type="button" className="km-button km-button--primary" disabled={busy} onClick={save}>{busy ? 'Procesando…' : creating ? 'Confirmar creación' : tab === 'password' ? 'Enviar correo' : 'Confirmar cambio'}</button></div>
            </div> : <form className="admin-account-stack" onSubmit={requestConfirmation} noValidate aria-busy={busy}>
              {(creating || tab === 'profile') && <div className="admin-account-grid">
                <label className="admin-account-label">Nombre(s)<input className="km-field" name="nombre" value={values.nombre} maxLength={150} required autoComplete="off" disabled={disabled} onChange={event => update('nombre', event.target.value)}/></label>
                <label className="admin-account-label">Apellidos<input className="km-field" name="apellidos" value={values.apellidos} maxLength={150} required autoComplete="off" disabled={disabled} onChange={event => update('apellidos', event.target.value)}/></label>
                <label className="admin-account-label admin-account-full">Teléfono (opcional)<input type="tel" className="km-field" name="telefono" value={values.telefono} maxLength={25} autoComplete="off" disabled={disabled} onChange={event => update('telefono', event.target.value)}/></label>
              </div>}
              {(creating || tab === 'email') && <label className="admin-account-label">{creating ? 'Correo electrónico' : 'Nuevo correo de acceso'}<input type="email" className="km-field" name="email" value={values.email} maxLength={254} required autoComplete="off" disabled={disabled} onChange={event => { update('email', event.target.value); update('emailVerified', false); }}/></label>}
              {creating && <div className="admin-account-stack">
                <label className="admin-account-label">Rol de la cuenta<select className="km-field" name="roleId" required value={values.roleId} disabled={disabled} onChange={event => update('roleId', event.target.value)}><option value="">Selecciona un rol</option>{roles.map(role => <option key={role.id} value={role.id}>{role.nombre}</option>)}</select></label>
                <label className="admin-account-active"><input type="checkbox" checked={values.active} disabled={disabled} onChange={event => update('active', event.target.checked)}/>Cuenta activa</label>
              </div>}
              {(creating || tab === 'email') && <Declaracion checked={values.emailVerified} disabled={disabled} onChange={value => update('emailVerified', value)}>Confirmo que verifiqué el control de este correo por el procedimiento institucional.</Declaracion>}
              {creating && <>
                <Declaracion checked={values.consentConfirmed} disabled={disabled} onChange={value => update('consentConfirmed', value)}>Confirmo que tengo constancia de que esta persona aceptó los términos y condiciones y recibió el aviso de privacidad.</Declaracion>
                <div className="admin-account-grid">
                  <label className="admin-account-label">Versión de términos<input className="km-field" name="termsVersion" value={values.termsVersion} maxLength={40} required disabled={disabled} onChange={event => update('termsVersion', event.target.value)}/></label>
                  <label className="admin-account-label">Versión del aviso de privacidad<input className="km-field" name="privacyVersion" value={values.privacyVersion} maxLength={40} required disabled={disabled} onChange={event => update('privacyVersion', event.target.value)}/></label>
                </div><p className="admin-account-note">Indica las versiones que constan en la aceptación de la persona.</p>
              </>}
              {!creating && tab === 'password' && <div className="admin-account-notice"><h3>Recuperar contraseña por correo</h3><p>Se enviará un correo de recuperación a <strong>{originalEmail || 'la cuenta seleccionada'}</strong>. La persona abrirá el enlace y escribirá su nueva contraseña en KaabMap.</p><p>No necesitas conocer ni escribir su contraseña, ni copiar enlaces. Si el correo de acceso es incorrecto, corrígelo primero en la pestaña Correo.</p></div>}
              {error && <p className="admin-account-error" role="alert">{error}</p>}
              {uncertain && <p className="admin-account-notice">Consulta el estado de la cuenta en la lista antes de repetir la operación.</p>}
              <div className="admin-account-actions"><button type="button" className="km-button" disabled={busy} onClick={close}>Cerrar</button><button type="submit" className="km-button km-button--primary" disabled={disabled}>{creating ? 'Revisar nueva cuenta' : tab === 'profile' ? 'Guardar datos' : tab === 'email' ? 'Cambiar correo' : 'Enviar correo de recuperación'}</button></div>
            </form>}
      </>}
    </div>
  </dialog>;
}
