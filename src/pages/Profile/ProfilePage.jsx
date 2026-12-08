import { useEffect, useRef, useState } from 'react';
import { OwnerHeader } from '../../components/ClientNavigation';
import AccessState from '../../components/AccessState';
import WorkspaceHeader from '../../components/WorkspaceHeader';
import ProfileAvatar from '../../components/ProfileAvatar';
import { perfilApi } from '../../features/profile/profileService';
import { datosPerfil, prepararAvatar } from '../../features/profile/profileModel.mjs';
import '../FieldReviews/FieldReviewsPage.css';
import './ProfilePage.css';

const boton = 'km-button', primario = 'km-button km-button--primary';
const formularioPerfil = perfil => ({ nombre: perfil.nombre, apellidos: perfil.apellidos, telefono: perfil.telefono });

export default function ProfilePage({ user, sessionReady, onLogout, onAccountChanged }) {
  return <div className="field-review km-with-nav">
    <OwnerHeader user={user} sessionReady={sessionReady} onLogout={onLogout} current="perfil"/>
    {sessionReady && user ? <main className="km-container km-workspace"><ProfilePanel key={user.id} user={user} onAccountChanged={onAccountChanged}/></main>
      : <AccessState user={user} ready={sessionReady} section="Mi perfil" required="Inicia sesión para consultar y editar tu perfil."/>}
  </div>;
}

export function ProfilePanel({ user, onAccountChanged, api = perfilApi }) {
  const [revision, actualizar] = useState(0);
  const [resultado, recibir] = useState(null);
  const [formulario, editar] = useState({ nombre: '', apellidos: '', telefono: '' });
  const [foto, elegirFoto] = useState(null);
  const [seleccionando, preparando] = useState(false);
  const [operacion, trabajar] = useState('');
  const [relectura, exigirRelectura] = useState(false);
  const [error, avisarError] = useState('');
  const [mensaje, avisar] = useState('');
  const [versionFoto, cambiarVersionFoto] = useState(0);
  const vivo = useRef(true), ocupado = useRef(false), vista = useRef({ url: null }), turnoFoto = useRef(0);
  const clave = user.id + ':' + revision;
  const respuesta = resultado?.clave === clave ? resultado : null;
  const perfil = respuesta?.perfil;
  let datosPendientes = false;
  if (perfil) {
    try { datosPendientes = JSON.stringify(datosPerfil(formulario)) !== JSON.stringify(datosPerfil(perfil)); }
    catch { datosPendientes = true; }
  }
  const pendiente = datosPendientes || Boolean(foto) || seleccionando;

  useEffect(() => {
    vivo.current = true;
    const previsualizacion = vista.current;
    return () => { vivo.current = false; if (previsualizacion.url) URL.revokeObjectURL(previsualizacion.url); };
  }, []);
  useEffect(() => {
    const control = new AbortController();
    Promise.resolve().then(() => api.consultar(user.id, { signal: control.signal }))
      .then(datos => {
        if (control.signal.aborted) return;
        recibir({ clave, perfil: datos }); editar(formularioPerfil(datos)); exigirRelectura(false);
      }).catch(fallo => {
        if (!control.signal.aborted) recibir({ clave, error: fallo.message || 'No se pudo consultar tu perfil.' });
      });
    return () => control.abort();
  }, [api, user.id, clave]);

  useEffect(() => {
    if (!pendiente && !operacion) return;
    function antesDeSalir(event) {
      event.preventDefault(); event.returnValue = '';
    }
    function navegar(event) {
      event.preventDefault();
      queueMicrotask(() => {
        const aviso = operacion ? 'Hay un guardado en curso. Puede completarse aunque salgas. ¿Quieres salir del perfil?'
          : 'Tienes cambios sin guardar en tu perfil. ¿Quieres salir y descartarlos?';
        if (window.confirm(aviso)) void event.detail?.continuar?.();
      });
    }
    window.addEventListener('beforeunload', antesDeSalir);
    window.addEventListener('kaabmap:before-owner-leave', navegar);
    return () => {
      window.removeEventListener('beforeunload', antesDeSalir);
      window.removeEventListener('kaabmap:before-owner-leave', navegar);
    };
  }, [pendiente, operacion]);

  function limpiarFoto() {
    turnoFoto.current++; preparando(false);
    if (vista.current.url) { URL.revokeObjectURL(vista.current.url); vista.current.url = null; }
    elegirFoto(null);
  }
  async function seleccionarFoto(event) {
    const archivo = event.target.files?.[0];
    event.target.value = '';
    if (!archivo) return;
    limpiarFoto(); avisarError(''); avisar(''); preparando(true);
    const turno = turnoFoto.current;
    try {
      await prepararAvatar(archivo);
      if (!vivo.current || turno !== turnoFoto.current) return;
      const url = URL.createObjectURL(archivo); vista.current.url = url;
      elegirFoto({ archivo, url });
    } catch (fallo) {
      if (vivo.current && turno === turnoFoto.current) avisarError(fallo.message);
    } finally {
      if (vivo.current && turno === turnoFoto.current) preparando(false);
    }
  }
  async function refrescarCabecera() {
    try {
      if (onAccountChanged) await onAccountChanged();
      return '';
    } catch { return ' El cambio se guardó, pero no se pudo actualizar la cabecera. Vuelve a consultar tu sesión.'; }
  }
  async function guardarDatos(event) {
    event.preventDefault();
    if (ocupado.current || relectura || !perfil) return;
    let datos;
    try { datos = datosPerfil(formulario); } catch (fallo) { avisarError(fallo.message); return; }
    ocupado.current = true; trabajar('datos'); avisarError(''); avisar('');
    try {
      const guardado = await api.guardarDatos(user.id, datos);
      if (!vivo.current) return;
      recibir({ clave, perfil: guardado }); editar(formularioPerfil(guardado));
      const nota = await refrescarCabecera();
      if (vivo.current) avisar('Tus datos personales se guardaron.' + nota);
    } catch (fallo) { reportarFallo(fallo); }
    finally { if (vivo.current) { ocupado.current = false; trabajar(''); } }
  }
  async function guardarFoto(quitar = false) {
    if (ocupado.current || relectura || !perfil || !quitar && !foto) return;
    if (quitar && !window.confirm('¿Quieres quitar la fotografía de tu perfil?')) return;
    ocupado.current = true; trabajar(quitar ? 'quitar' : 'foto'); avisarError(''); avisar('');
    try {
      const guardado = quitar ? await api.quitarFoto(user.id) : await api.subirFoto(user.id, foto.archivo);
      if (!vivo.current) return;
      recibir({ clave, perfil: guardado }); limpiarFoto(); cambiarVersionFoto(valor => valor + 1);
      const nota = await refrescarCabecera();
      if (vivo.current) avisar((quitar ? 'La fotografía se quitó de tu perfil.' : 'Tu fotografía se guardó.') + nota);
    } catch (fallo) { reportarFallo(fallo); }
    finally { if (vivo.current) { ocupado.current = false; trabajar(''); } }
  }
  function reportarFallo(fallo) {
    if (!vivo.current) return;
    exigirRelectura(fallo.incierto === true);
    avisarError(fallo.message);
  }
  function volverConsultar() {
    if (ocupado.current || pendiente && !window.confirm('¿Descartar los cambios pendientes y consultar tu perfil guardado?')) return;
    limpiarFoto(); avisarError(''); avisar(''); cambiarVersionFoto(valor => valor + 1); actualizar(valor => valor + 1);
  }

  return <section className="profile-page" aria-label="Edición de mi perfil">
    <WorkspaceHeader title="Mi perfil" description="Actualiza tus datos personales y la fotografía de tu cuenta.">
      <button className={boton} type="button" disabled={!!operacion} onClick={volverConsultar}>Volver a consultar</button>
    </WorkspaceHeader>
    {!respuesta ? <p role="status" className="profile-notice">Consultando tu información…</p>
      : respuesta.error ? <div role="alert" className="profile-alert"><p>{respuesta.error}</p>
        <button className={boton} onClick={volverConsultar}>Reintentar</button></div>
        : perfil && <>
          {error && <p role="alert" className="profile-alert">{error}</p>}
          {mensaje && <p role="status" className="profile-notice">{mensaje}</p>}
          {operacion && <p role="status" className="profile-notice">Guardando {operacion === 'datos' ? 'tus datos' : 'el cambio de fotografía'}…</p>}
          <div className="profile-grid">
            <section className="km-panel profile-photo-card" aria-label="Mi fotografía">
              <h2>Fotografía de perfil</h2>
              <div className="profile-photo-preview">
                {foto ? <img className="profile-photo-selected" src={foto.url} alt="Vista previa de la fotografía seleccionada"/>
                  : <ProfileAvatar actor={user.id} nombre={perfil.nombre} ruta={perfil.foto}
                    version={versionFoto} className="profile-photo-avatar" etiqueta="Fotografía de tu perfil" api={api}/>}
              </div>
              <p className="profile-photo-name">{perfil.nombre} {perfil.apellidos}</p>
              <p className="profile-help">JPEG, PNG o WebP · Hasta 5 MiB.</p>
              <label className="profile-file-label">Elegir fotografía
                <input type="file" accept="image/jpeg,image/png,image/webp" disabled={!!operacion || seleccionando || relectura} onChange={seleccionarFoto}/>
              </label>
              {seleccionando && <p role="status" className="profile-help">Revisando la fotografía…</p>}
              {foto && <p className="profile-help">{foto.archivo.name || 'Fotografía seleccionada'} · Lista para guardar.</p>}
              <div className="profile-photo-actions">
                <button type="button" className={primario} disabled={!foto || !!operacion || seleccionando || relectura} onClick={() => guardarFoto()}>Guardar fotografía</button>
                {foto && <button type="button" className={boton} disabled={!!operacion} onClick={limpiarFoto}>Cancelar selección</button>}
                {perfil.foto && <button type="button" className={boton} disabled={!!operacion || seleccionando || relectura} onClick={() => guardarFoto(true)}>Quitar fotografía</button>}
              </div>
            </section>
            <section className="km-panel profile-data-card">
              <h2>Datos personales</h2><p className="profile-help">Estos datos corresponden a tu propia cuenta.</p>
              <form onSubmit={guardarDatos}>
                <fieldset disabled={!!operacion || relectura}><legend className="sr-only">Editar mis datos personales</legend>
                  <label>Nombre<input autoComplete="given-name" required value={formulario.nombre} onChange={event => editar(antes => ({ ...antes, nombre: event.target.value }))}/></label>
                  <label>Apellidos<input autoComplete="family-name" required value={formulario.apellidos} onChange={event => editar(antes => ({ ...antes, apellidos: event.target.value }))}/></label>
                  <label className="profile-full">Teléfono <span className="profile-optional">(opcional)</span>
                    <input type="tel" autoComplete="tel" value={formulario.telefono} onChange={event => editar(antes => ({ ...antes, telefono: event.target.value }))}/></label>
                </fieldset>
                <div className="profile-save-line"><span>{datosPendientes ? 'Tienes datos sin guardar.' : 'Tus datos están actualizados.'}</span>
                  <button className={primario} disabled={!datosPendientes || !!operacion || relectura}>Guardar datos</button></div>
              </form>
              <dl className="profile-account-info">
                <div><dt>Correo de la cuenta</dt><dd>{user.email || 'No disponible'}</dd></div>
                <div><dt>Rol asignado</dt><dd>{user.roleName || 'No disponible'}</dd></div>
              </dl>
              <a className={boton} href="#seguridad">Seguridad de la cuenta</a>
            </section>
          </div>
        </>}
  </section>;
}
