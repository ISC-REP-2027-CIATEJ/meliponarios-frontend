import WorkspaceHeader from '../../components/WorkspaceHeader';
import AccessState from '../../components/AccessState';
import { useEffect, useRef, useState } from 'react';
import { OwnerHeader } from '../../components/ClientNavigation';
import { isAdminUser } from '../../features/adminUsers/adminUsersModel.mjs';
import { catalogoEspecies } from '../../features/adminSpecies/especiesService';
import { ESPECIES_POR_PAGINA, filtrarEspecies, prepararNombresEspecie } from '../../features/adminSpecies/especiesModel.mjs';
import { errorArchivoEspecie, mediosEspecie } from '../../features/adminSpecies/mediosEspecie.mjs';
import Icon from '../Explore/Icon';
import './AdminSpeciesPage.css';

const fecha = value => new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeZone: 'America/Mexico_City' }).format(new Date(value));

function DialogoEspecie({ children, cerrar }) {
  const ref = useRef(null);
  useEffect(() => {
    const element = ref.current, anterior = document.activeElement;
    element.showModal();
    return () => { if (element.open) element.close(); if (anterior?.isConnected) anterior.focus(); };
  }, []);
  return <dialog ref={ref} className="km-dialog ce-dialog" aria-labelledby="ce-dialog-title"
    onCancel={event => { event.preventDefault(); cerrar(); }}>{children}</dialog>;
}

function useVistaPrevia(archivo) {
  const [url, setUrl] = useState(null);
  // La URL temporal es un recurso externo del navegador: se crea y se libera con el archivo.
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    if (!archivo) { setUrl(null); return undefined; }
    const enlace = URL.createObjectURL(archivo);
    setUrl(enlace);
    return () => URL.revokeObjectURL(enlace);
  }, [archivo]);
  return url;
}

const etiquetasMedio = {
  imagen: { titulo: 'Foto de la abeja', opcional: '(opcional)', vacio: 'Esta especie todavía no tiene foto.' },
  audio: { titulo: 'Audio de pronunciación', opcional: '(opcional)', vacio: 'Esta especie todavía no tiene audio.' },
};

function CampoMedio({ tipo, especie, api, valor, cambiar, deshabilitado }) {
  const config = mediosEspecie[tipo], textos = etiquetasMedio[tipo];
  const input = useRef(null);
  const [aviso, setAviso] = useState('');
  const actual = especie ? api.urlMedio(especie, tipo) : null;
  const archivo = valor instanceof Blob ? valor : null, retirar = valor === 'quitar';
  const nueva = useVistaPrevia(archivo);
  const vista = nueva || (!retirar ? actual : null);
  function limpiar() { if (input.current) input.current.value = ''; setAviso(''); }
  return <fieldset className="ce-media" disabled={deshabilitado} aria-describedby={'ce-ayuda-' + tipo}>
    <legend>{textos.titulo} <span>{textos.opcional}</span></legend>
    <div className="ce-media-preview" data-tipo={tipo}>
      {vista ? tipo === 'imagen'
        ? <img src={vista} alt={(archivo ? 'Vista previa de la foto elegida para ' : 'Foto actual de ') + (especie?.nombre_cientifico || 'la especie')}/>
        : <audio controls preload="metadata" src={vista} aria-label={archivo ? 'Escuchar el audio elegido' : 'Escuchar el audio actual'}/>
        : <p className="ce-secondary">{retirar ? (tipo === 'imagen' ? 'La foto actual se retirará al guardar.' : 'El audio actual se retirará al guardar.') : textos.vacio}</p>}
      {(archivo || actual) && !retirar && <p className="ce-media-state">{archivo ? 'Archivo elegido: ' + (archivo.name || tipo) : 'Se conserva el archivo actual.'}</p>}
    </div>
    <label className="ce-file">
      <span>{actual || archivo ? (tipo === 'imagen' ? 'Elegir otra foto' : 'Elegir otro audio') : (tipo === 'imagen' ? 'Elegir foto' : 'Elegir audio')}</span>
      <input ref={input} type="file" accept={Object.keys(config.formatos).join(',')} aria-describedby={'ce-ayuda-' + tipo}
        onChange={event => {
          const elegido = event.target.files?.[0];
          if (!elegido) return;
          const problema = errorArchivoEspecie(tipo, elegido);
          if (problema) { event.target.value = ''; setAviso(problema); return; }
          setAviso(''); cambiar(elegido);
        }}/>
    </label>
    <p id={'ce-ayuda-' + tipo} className="ce-secondary">{tipo === 'audio'
      ? 'Un archivo por especie con la pronunciación del nombre en maya y, si corresponde, de los nombres común y científico. ' + config.ayuda
      : 'Foto de la abeja que identifica a esta especie. ' + config.ayuda}</p>
    {aviso && <p role="alert" className="km-status">{aviso}</p>}
    <div className="ce-actions ce-media-actions">
      {archivo && <button type="button" className="km-button" onClick={() => { limpiar(); cambiar(null); }}>Descartar archivo elegido</button>}
      {actual && !archivo && <button type="button" className="km-button" aria-pressed={retirar}
        onClick={() => { limpiar(); cambiar(retirar ? null : 'quitar'); }}>{retirar ? 'Conservar archivo actual' : tipo === 'imagen' ? 'Retirar foto' : 'Retirar audio'}</button>}
    </div>
  </fieldset>;
}

function resumenMedio(tipo, valor, especie, api) {
  if (valor instanceof Blob) return 'Nuevo archivo: ' + (valor.name || tipo);
  if (valor === 'quitar') return 'Se retirará el archivo actual';
  return especie && api.urlMedio(especie, tipo) ? 'Se conserva el archivo actual' : 'Sin archivo';
}

function EditorEspecie({ especie, api, ocupado, bloqueado, error, cerrar, guardar }) {
  const [cientifico, setCientifico] = useState(especie?.nombre_cientifico || '');
  const [comun, setComun] = useState(especie?.nombre_comun || '');
  const [medios, setMedios] = useState({ imagen: null, audio: null });
  const [revision, revisar] = useState(null), [validacion, validar] = useState('');
  const conMedios = !especie || Object.hasOwn(especie, 'imagen_storage');
  function enviar(event) {
    event.preventDefault();
    if (ocupado || bloqueado) return;
    if (revision) {
      guardar({ nombreCientifico: revision.p_nombre_cientifico, nombreComun: revision.p_nombre_comun || '', medios: conMedios ? medios : {} });
      return;
    }
    try { revisar(prepararNombresEspecie({ nombreCientifico: cientifico, nombreComun: comun })); validar(''); }
    catch (fallo) { validar(fallo.message); }
  }
  return <DialogoEspecie cerrar={cerrar}><form onSubmit={enviar} className="ce-editor">
    <div className="ce-dialog-heading"><span className="km-icon-tile"><Icon name="bee" size={25}/></span>
      <div><p className="ce-eyebrow">Catálogo de especies</p><h2 id="ce-dialog-title">{especie ? 'Editar especie' : 'Crear especie'}</h2></div></div>
    {revision ? <div className="ce-preview">
      <h3>Revisa los datos antes de guardar</h3>
      <dl><div><dt>Nombre científico</dt><dd><i>{revision.p_nombre_cientifico}</i></dd></div>
        <div><dt>Nombre común</dt><dd>{revision.p_nombre_comun || 'Sin nombre común'}</dd></div>
        {conMedios && <><div><dt>Foto de la abeja</dt><dd>{resumenMedio('imagen', medios.imagen, especie, api)}</dd></div>
          <div><dt>Audio de pronunciación</dt><dd>{resumenMedio('audio', medios.audio, especie, api)}</dd></div></>}</dl>
      <p>{especie ? 'Los registros existentes conservarán su relación con esta especie.' : 'La especie se creará activa y estará disponible en los registros nuevos.'}</p>
    </div> : <>
      <fieldset disabled={ocupado || bloqueado}>
        <label htmlFor="ce-cientifico">Nombre científico <span>(obligatorio)</span></label>
        <input id="ce-cientifico" className="km-field" autoFocus required minLength={3} maxLength={180} value={cientifico}
          aria-describedby="ce-nombres-ayuda" onChange={event => { setCientifico(event.target.value); validar(''); }}/>
        <label htmlFor="ce-comun">Nombre común <span>(opcional)</span></label>
        <input id="ce-comun" className="km-field" maxLength={180} value={comun} onChange={event => { setComun(event.target.value); validar(''); }}/>
        <p className="ce-secondary" id="ce-nombres-ayuda">Nombre científico de 3 a 180 caracteres. El nombre común puede quedar vacío.</p>
      </fieldset>
      {conMedios ? Object.keys(mediosEspecie).map(tipo => <CampoMedio key={tipo} tipo={tipo} especie={especie} api={api}
        valor={medios[tipo]} deshabilitado={ocupado || bloqueado}
        cambiar={valor => { setMedios(actual => ({ ...actual, [tipo]: valor })); validar(''); }}/>)
        : <p className="ce-secondary">La foto y el audio no están disponibles en esta versión del catálogo.</p>}
    </>}
    {(error || validacion) && <p role="alert" className="km-status">{validacion || error}</p>}
    <div className="ce-actions"><button type="button" className="km-button" disabled={ocupado} onClick={cerrar}>Cerrar</button>
      {revision && <button type="button" className="km-button" disabled={ocupado || bloqueado} onClick={() => revisar(null)}>Volver a editar</button>}
      <button type="submit" className="km-button km-button--primary" disabled={ocupado || bloqueado}>
        {ocupado ? (medios.imagen instanceof Blob || medios.audio instanceof Blob ? 'Subiendo y guardando…' : 'Guardando…') : revision ? 'Confirmar guardado' : 'Revisar datos'}</button></div>
  </form></DialogoEspecie>;
}

function Catalogo({ user, api }) {
  const [revision, refrescar] = useState(0), [datos, setDatos] = useState(null), [errorLista, setErrorLista] = useState('');
  const [busqueda, buscar] = useState(''), [estado, setEstado] = useState('todas'), [pagina, paginar] = useState(0);
  const [operacion, abrir] = useState(null), [mensaje, avisar] = useState(''), [error, setError] = useState('');
  const [ocupado, ocupar] = useState(false), [bloqueado, bloquear] = useState(false);
  const lock = useRef(false), montado = useRef(false);
  useEffect(() => { montado.current = true; return () => { montado.current = false; }; }, []);
  useEffect(() => {
    const abort = new AbortController(); let vigente = true;
    api.listar(user.id, { signal: abort.signal }).then(rows => { if (vigente) setDatos(rows); })
      .catch(fallo => { if (vigente && fallo.name !== 'AbortError') setErrorLista(fallo.message); });
    return () => { vigente = false; abort.abort(); };
  }, [api, user.id, revision]);
  function actualizar() { if (lock.current) return; setDatos(null); setErrorLista(''); refrescar(n => n + 1); }
  function editar(tipo, especie = null) { if (lock.current) return; avisar(''); setError(''); bloquear(false); abrir({ tipo, especie }); }
  function cerrar() { if (lock.current) return; abrir(null); if (bloqueado) actualizar(); }
  async function guardar(nombres) {
    if (lock.current || bloqueado || !operacion) return;
    lock.current = true; ocupar(true); setError('');
    const seleccion = operacion;
    try {
      if (seleccion.tipo === 'estado') await api.cambiarEstado(user.id, seleccion.especie);
      else await api.guardar(user.id, seleccion.especie, nombres, nombres.medios);
      if (!montado.current) return;
      avisar(seleccion.tipo === 'estado' ? (seleccion.especie.activo ? 'Especie desactivada. Sus registros históricos se conservan.' : 'Especie activada.')
        : seleccion.especie ? 'Especie actualizada.' : 'Especie creada y disponible en el catálogo.');
      abrir(null); setDatos(null); setErrorLista(''); refrescar(n => n + 1);
    } catch (fallo) {
      if (montado.current) { setError(fallo.message); bloquear(Boolean(fallo.bloqueante || fallo.incierto)); }
    } finally { lock.current = false; if (montado.current) ocupar(false); }
  }
  const filas = filtrarEspecies(datos || [], busqueda, estado), paginas = Math.max(1, Math.ceil(filas.length / ESPECIES_POR_PAGINA));
  const actual = Math.min(pagina, paginas - 1), activas = datos?.filter(row => row.activo).length || 0;
  return <main className="km-container km-workspace ce-page">
    <WorkspaceHeader title="Catálogo de especies" description="Administra las especies que se utilizan en los meliponarios y las visitas técnicas.">
      <div className="ce-actions"><button type="button" className="km-button" disabled={ocupado || !datos && !errorLista} onClick={actualizar}><Icon name="refresh" size={18}/>Actualizar</button>
        <button type="button" className="km-button km-button--primary" disabled={ocupado || !datos} onClick={() => editar('editar')}>Crear especie</button></div>
    </WorkspaceHeader>
    {mensaje && <p role="status" className="km-status ce-notice">{mensaje}</p>}
    {datos && <dl className="ce-summary" aria-label="Resumen del catálogo">
      <div className="km-panel"><dt>Especies registradas</dt><dd>{datos.length}</dd></div>
      <div className="km-panel"><dt>Activas</dt><dd>{activas}</dd></div>
      <div className="km-panel"><dt>Inactivas</dt><dd>{datos.length - activas}</dd></div>
    </dl>}
    <section className="km-panel km-inset" aria-label="Listado del catálogo">
      <div className="ce-filters"><label>Buscar especie<input className="km-field" type="search" maxLength={180} value={busqueda}
        placeholder="Nombre científico o común" onChange={event => { buscar(event.target.value); paginar(0); }}/></label>
        <label>Estado<select className="km-field" value={estado} onChange={event => { setEstado(event.target.value); paginar(0); }}>
          <option value="todas">Todas</option><option value="activas">Activas</option><option value="inactivas">Inactivas</option></select></label></div>
      {!datos && !errorLista && <p role="status" className="ce-loading">Consultando catálogo de especies…</p>}
      {errorLista && <p role="alert" className="km-status">{errorLista}</p>}
      {datos && <><p className="ce-secondary ce-count" role="status">{filas.length} {filas.length === 1 ? 'especie' : 'especies'} en esta consulta</p>
        <div className="ce-grid">{filas.slice(actual * ESPECIES_POR_PAGINA, (actual + 1) * ESPECIES_POR_PAGINA).map(row =>
          <article key={row.id} className="ce-card"><div className="ce-card-top">{api.urlMedio(row, 'imagen')
            ? <img className="ce-card-photo" src={api.urlMedio(row, 'imagen')} alt="" loading="lazy"/>
            : <span className="km-icon-tile"><Icon name="bee" size={24}/></span>}
            <span className="ce-status" data-active={row.activo}>{row.activo ? 'Activa' : 'Inactiva'}</span></div>
            <h2><i>{row.nombre_cientifico}</i></h2><p>{row.nombre_comun || 'Sin nombre común'}</p>
            <p className="ce-secondary">Actualizada: {fecha(row.fecha_actualizacion)}</p>
            {Object.hasOwn(row, 'imagen_storage') && <p className="ce-secondary">{[row.imagen_storage ? 'Con foto' : 'Sin foto', row.audio_storage ? 'con audio' : 'sin audio'].join(' · ')}</p>}
            <div className="ce-actions"><button type="button" className="km-button" disabled={ocupado} onClick={() => editar('editar', row)}>Editar</button>
              <button type="button" className="km-button km-button--soft" disabled={ocupado} onClick={() => editar('estado', row)}>{row.activo ? 'Desactivar' : 'Activar'}</button></div>
          </article>)}</div>
        {!filas.length && <div className="km-empty"><span className="km-icon-tile"><Icon name="bee" size={28}/></span>
          <h2 className="km-section-title">{datos.length ? 'Sin coincidencias' : 'El catálogo está vacío'}</h2>
          <p>{datos.length ? 'Prueba otro nombre o cambia el estado seleccionado.' : 'Crea la primera especie para que el equipo pueda utilizarla en sus registros.'}</p>
          {datos.length > 0 && <button type="button" className="km-button" onClick={() => { buscar(''); setEstado('todas'); paginar(0); }}>Limpiar filtros</button>}</div>}
        {paginas > 1 && <nav className="ce-pagination" aria-label="Páginas del catálogo de especies">
          <button type="button" className="km-button" disabled={!actual || ocupado} onClick={() => paginar(actual - 1)}>Anterior</button>
          <span>{actual + 1} de {paginas}</span><button type="button" className="km-button" disabled={actual + 1 === paginas || ocupado} onClick={() => paginar(actual + 1)}>Siguiente</button></nav>}</>}
    </section>
    <p className="ce-preserve"><Icon name="records" size={20}/>Las especies inactivas se conservan en fichas e inventarios anteriores y dejan de estar disponibles para registros nuevos.</p>
    {operacion?.tipo === 'editar' && <EditorEspecie especie={operacion.especie} api={api} ocupado={ocupado} bloqueado={bloqueado} error={error} cerrar={cerrar} guardar={guardar}/>}
    {operacion?.tipo === 'estado' && <DialogoEspecie cerrar={cerrar}><div className="ce-editor">
      <h2 id="ce-dialog-title">{operacion.especie.activo ? 'Desactivar especie' : 'Activar especie'}</h2>
      <p>Confirma el cambio de estado de <strong><i>{operacion.especie.nombre_cientifico}</i></strong>.</p>
      <p className="ce-preview">{operacion.especie.activo ? 'Se conservarán sus registros históricos. La especie dejará de ofrecerse para nuevas capturas.'
        : 'La especie volverá a estar disponible en los registros nuevos.'}</p>
      {error && <p className="km-status" role="alert">{error}</p>}
      <div className="ce-actions"><button type="button" className="km-button" disabled={ocupado} onClick={cerrar}>Cerrar</button>
        <button type="button" className="km-button km-button--primary" disabled={ocupado || bloqueado} onClick={() => guardar()}>{ocupado ? 'Guardando…' : 'Confirmar cambio'}</button></div>
    </div></DialogoEspecie>}
  </main>;
}

export default function AdminSpeciesPage({ user, sessionReady, onLogout, api = catalogoEspecies }) {
  return <div className="km-with-nav"><OwnerHeader user={user} sessionReady={sessionReady} onLogout={onLogout}/>
    {sessionReady && isAdminUser(user) && !user.mfaRequired ? <Catalogo key={user.id} user={user} api={api}/>
      : <AccessState user={user} ready={sessionReady} section="Catálogo de especies" required="El catálogo se administra con una cuenta de administrador general con verificación en dos pasos.">{user?.mfaRequired && <a className="km-button km-button--primary" href="#seguridad">Verificar cuenta</a>}</AccessState>}
  </div>;
}
