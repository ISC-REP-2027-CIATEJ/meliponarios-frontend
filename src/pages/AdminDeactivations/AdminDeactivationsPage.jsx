import WorkspaceHeader from '../../components/WorkspaceHeader';
import { RecordFacts, RecordNote } from '../../components/RecordDetails';
import AccessState from '../../components/AccessState';
import { useCallback, useEffect, useRef, useState } from 'react';
import { OwnerHeader } from '../../components/ClientNavigation';
import { supabase,comprobarConfiguracion } from '../../lib/supabase';
import { crearBajasApi } from '../../features/adminDeactivations/deactivationsApi.mjs';
import { instanteVisible } from '../../features/visits/visitDates.mjs';
import { comprobarRetiroPublico } from '../../features/publicMeliponarios/publicService';
import Icon from '../Explore/Icon';
import '../FieldReviews/FieldReviewsPage.css';
import './AdminDeactivationsPage.css';

function diasEspera(fecha){
  const ms=Date.parse(fecha);
  return Number.isFinite(ms)?Math.max(0,Math.floor((Date.now()-ms)/86400000)):null;
}

const api=crearBajasApi(supabase);
export default function AdminDeactivationsPage({user,sessionReady,onLogout}) {
  return <div className="field-review km-with-nav">
    <OwnerHeader user={user} sessionReady={sessionReady} onLogout={onLogout}/>
    {sessionReady && Number(user?.roleId) === 1 ? <Bandeja key={user.id} user={user}/>
      : <AccessState user={user} ready={sessionReady} section="Solicitudes de baja" required="Las solicitudes se revisan con una cuenta de administrador general."/>}
  </div>;
}
function Bandeja({user}) {
  const [estado,cambiar]=useState({cargando:true,filas:[],error:''});
  const [version,actualizar]=useState(0);
  const [busqueda,buscar]=useState('');
  const [pagina,ir]=useState(0);
  const [seleccion,abrir]=useState(null);
  const dialogo=useRef(null);
  const [decision,elegirDecision]=useState('');
  const [comentario,escribir]=useState('');
  const [ocupado,esperar]=useState(false);
  const [incierto,marcar]=useState(false);
  const [errorOperacion,fallar]=useState('');
  const candado=useRef(false);
  const vivo=useRef(false);
  useEffect(()=>{vivo.current=true;return()=>{vivo.current=false;};},[]);
  useEffect(()=>{
    let vigente=true;
    Promise.resolve().then(()=>{comprobarConfiguracion();return api.pendientes(user.id);})
      .then(filas=>{if(vigente)cambiar({cargando:false,filas,error:''});})
      .catch(error=>{if(vigente)cambiar({cargando:false,filas:[],error:error.message});});
    return()=>{vigente=false;};
  },[user.id,version]);
  useEffect(()=>{if(seleccion)dialogo.current?.showModal();},[seleccion]);
  useEffect(()=>{
    if(!seleccion)return;
    function proteger(e){
      if(e.type==='beforeunload'){if(ocupado||comentario){e.preventDefault();e.returnValue='';}}
      else if(ocupado || (comentario && !seleccion.resolucion && !window.confirm('¿Salir sin terminar la resolución?'))) e.preventDefault();
    }
    window.addEventListener('beforeunload',proteger);
    window.addEventListener('kaabmap:before-owner-leave',proteger);
    return()=>{window.removeEventListener('beforeunload',proteger);window.removeEventListener('kaabmap:before-owner-leave',proteger);};
  },[seleccion,ocupado,comentario]);
  function abrirSolicitud(s){elegirDecision('');escribir('');marcar(false);fallar('');abrir(s);}
  function cerrar(){
    if(candado.current)return;
    if(comentario&&!seleccion?.resolucion&&!window.confirm('¿Cerrar sin terminar la resolución?'))return;
    if(incierto)refrescar();
    else abrir(null);
  }
  async function resolver(e){
    e.preventDefault();
    if(candado.current||incierto||!seleccion)return;
    const efecto=decision==='aprobar'?'La baja se aprobará y se retirará la ficha pública, conservando el historial.':'La solicitud quedará rechazada.';
    if(!window.confirm(efecto+' ¿Confirmar la resolución de '+seleccion.nombre+'?'))return;
    candado.current=true;esperar(true);fallar('');
    try{
      await api.resolver(user.id,seleccion.id,decision,comentario,seleccion.registro);
      if(!vivo.current)return;
      abrir({...seleccion,resolucion:decision,comentario});
      cambiar(prev=>({...prev,filas:prev.filas.filter(s=>s.id!==seleccion.id)}));
      actualizar(v=>v+1);
    }catch(error){if(vivo.current){fallar(error.message);marcar(error.sinEscritura!==true);}}
    finally{candado.current=false;if(vivo.current)esperar(false);}
  }
  async function comprobarResolucion(){
    if(candado.current)return;
    candado.current=true;esperar(true);fallar('');
    try{
      let retiro;
      try { retiro=await api.estadoRetiro(user.id,seleccion.id); }
      catch (error) { if(error.code!=='FUNCION_AUSENTE')throw error; }
      if(retiro && retiro.registro!==seleccion.registro)throw new Error('La solicitud corresponde a otro registro. Actualiza la bandeja.');
      const filas=await api.pendientes(user.id);
      if(!vivo.current)return;
      cambiar({cargando:false,filas,error:''});
      const pendiente=filas.some(s=>s.id===seleccion.id);
      if(pendiente && (!retiro || retiro.solicitud==='pendiente')){
        marcar(false);fallar('La solicitud sigue pendiente. Revisa tus datos antes de volver a confirmar.');
      }else if(!pendiente && retiro && retiro.solicitud!=='pendiente'){
        marcar(false);
        abrir({...seleccion,resolucion:retiro.solicitud==='aprobada'?'aprobar':'rechazar',comentario:retiro.comentario});
      }else if(!pendiente && !retiro){
        marcar(false);
        abrir({...seleccion,resolucion:'resultado-por-confirmar'});
        fallar('La solicitud dejó de aparecer entre las pendientes. Consulta con la administración para confirmar cómo se resolvió.');
      }else{
        fallar('Las consultas devolvieron estados distintos. Comprueba la solicitud de nuevo.');
      }
    }catch(error){if(vivo.current)fallar(error.message);}
    finally{candado.current=false;if(vivo.current)esperar(false);}
  }
  function refrescar(){if(candado.current)return;abrir(null);cambiar({cargando:true,filas:[],error:''});actualizar(v=>v+1);}
  const filas=estado.filas.filter(s=>[s.nombre,s.cliente,s.motivo].join(' ').toLocaleLowerCase('es-MX').includes(busqueda.trim().toLocaleLowerCase('es-MX')));
  const ultima=Math.max(0,Math.ceil(filas.length/12)-1);
  const actual=Math.min(pagina,ultima);
  return <main className="km-container km-workspace">
    <WorkspaceHeader title="Solicitudes de baja" description="Consulta los registros que sus propietarios solicitaron desactivar.">
      <button className="km-button" disabled={estado.cargando||ocupado} onClick={refrescar}>Actualizar solicitudes</button></WorkspaceHeader>
    {!estado.cargando&&!estado.error&&<dl className="bj-summary" aria-label="Resumen de solicitudes">
      <div className="km-panel"><dt>Pendientes</dt><dd>{estado.filas.length}</dd></div>
      <div className="km-panel"><dt>Más de 7 días en espera</dt><dd>{estado.filas.filter(s=>diasEspera(s.fecha)>7).length}</dd></div>
      <div className="km-panel"><dt>Propietarios</dt><dd>{new Set(estado.filas.map(s=>s.cliente)).size}</dd></div>
    </dl>}
    <section className="km-panel km-inset" aria-label="Solicitudes pendientes">
      <label className="bj-search">Buscar meliponario o propietario
        <span className="bj-search-field"><Icon name="search" size={18}/><input type="search" className="km-field" maxLength={180} value={busqueda}
          placeholder="Nombre del meliponario, propietario o motivo" onChange={e=>{buscar(e.target.value);ir(0);}}/></span></label>
      {estado.cargando?<p role="status" className="bj-empty">Consultando solicitudes…</p>:estado.error?<p role="alert" className="km-status bj-empty">{estado.error}</p>:<>
        <p className="bj-count" role="status">{filas.length} {filas.length===1?'solicitud pendiente':'solicitudes pendientes'}{busqueda.trim()?' en esta búsqueda':''}</p>
        <div className="bj-grid">{filas.slice(actual*12,actual*12+12).map(s=>{
          const dias=diasEspera(s.fecha);
          return <article className="bj-card" key={s.id}>
            <div className="bj-card-top">
              <span className="bj-avatar" aria-hidden="true"><Icon name="bee" size={22}/></span>
              <span className="bj-status" data-urgente={dias>7||undefined}>{dias===null?'Pendiente':dias<1?'Pendiente · hoy':'Pendiente · '+dias+(dias===1?' día':' días')}</span>
            </div>
            <h3>{s.nombre}</h3>
            <ul className="bj-meta" role="list">
              <li><Icon name="user" size={16}/><span><span className="sr-only">Propietario: </span>{s.cliente}</span></li>
              <li><Icon name="records" size={16}/><span><span className="sr-only">Registrada: </span>{instanteVisible(s.fecha)}</span></li>
            </ul>
            <blockquote className="bj-motivo"><span>Motivo</span><p>{s.motivo}</p></blockquote>
            <button className="km-button km-button--primary bj-open" onClick={()=>abrirSolicitud(s)}>Revisar solicitud<Icon name="arrow" size={17}/></button>
          </article>;})}</div>
        {!filas.length&&<p className="km-status bj-empty">{busqueda?'Sin coincidencias.':'No hay solicitudes de baja pendientes.'}</p>}
        {ultima>0&&<nav className="bj-pagination" aria-label="Páginas de solicitudes">
          <button className="km-button" disabled={!actual} onClick={()=>ir(actual-1)}>Anterior</button><span>{actual+1} de {ultima+1}</span>
          <button className="km-button" disabled={actual===ultima} onClick={()=>ir(actual+1)}>Siguiente</button></nav>}
      </>}
    </section>
    {seleccion&&<dialog className="km-dialog km-dialog--stack" ref={dialogo} aria-labelledby="baja-detalle-titulo" onCancel={e=>{e.preventDefault();cerrar();}}>
      <h2 id="baja-detalle-titulo" className="text-2xl font-bold">{seleccion.nombre}</h2>
      <RecordFacts items={[['Propietario', seleccion.cliente], ['Solicitud registrada', instanteVisible(seleccion.fecha), true]]}/>
      <RecordNote title="Motivo de la solicitud">{seleccion.motivo}</RecordNote>
      {seleccion.resolucion ? <p role="status" className="rounded-xl bg-soft p-4">{seleccion.resolucion==='aprobar'
        ?'Solicitud aprobada. Se está comprobando el retiro de la ficha pública.'
          :seleccion.resolucion==='rechazar'?'Solicitud rechazada y comentario guardado.':'La solicitud ya no está en la bandeja pendiente.'}</p>
        :<form onSubmit={resolver} className="grid gap-4">
          <label>Decisión<select required className="review-field mt-2" value={decision} disabled={ocupado||incierto} onChange={e=>elegirDecision(e.target.value)}>
            <option value="">Selecciona una decisión</option><option value="aprobar">Aprobar la solicitud de baja</option><option value="rechazar">Rechazar la solicitud</option>
          </select></label>
          <label>Comentario de resolución<textarea required minLength={10} maxLength={1000} className="review-field mt-2" value={comentario} disabled={ocupado||incierto} onChange={e=>escribir(e.target.value)}/></label>
          <p className="text-sm text-muted">Escribe entre 10 y 1000 caracteres. Al aprobar se bloquea la publicación y se conserva el historial.</p>
          <button className={`km-button ${decision==='aprobar'?'km-button--danger':'km-button--primary'} justify-self-start`}
            disabled={ocupado||incierto||!decision||Array.from(comentario.trim()).length<10}>{ocupado?'Consultando…':'Confirmar resolución'}</button>
          {incierto&&<button type="button" className="km-button justify-self-start" disabled={ocupado} onClick={comprobarResolucion}>Comprobar solicitud</button>}
        </form>}
      {seleccion.comentario&&<RecordNote title="Comentario de resolución">{seleccion.comentario}</RecordNote>}
      {errorOperacion&&<p role="alert" className="text-[#944c32]">{errorOperacion}</p>}
      <ConsultaPublica key={seleccion.id+':'+(seleccion.resolucion||'pendiente')} registro={seleccion.registro} solicitud={seleccion.id} usuario={user.id} aprobada={seleccion.resolucion==='aprobar'}/>
      <button className="km-button justify-self-start" disabled={ocupado} onClick={cerrar}>Cerrar</button>
    </dialog>}
  </main>;
}
function ConsultaPublica({registro,solicitud,usuario,aprobada}) {
  const [resultado,mostrar]=useState(null);
  const [ocupado,esperar]=useState(false);
  const [error,fallar]=useState('');
  const candado=useRef(false);
  const vivo=useRef(false);
  useEffect(()=>{vivo.current=true;return()=>{vivo.current=false;};},[]);
  const comprobar=useCallback(async()=>{
    if(candado.current)return;
    candado.current=true;esperar(true);mostrar(null);fallar('');
    try{
      const [{ficha,galeriaVacia},retiro]=await Promise.all([
        comprobarRetiroPublico(registro),
        aprobada?api.estadoRetiro(usuario,solicitud):Promise.resolve(null),
      ]);
      if(retiro && retiro.registro!==registro)throw new Error('No se pudo comprobar el retiro de este meliponario.');
      if(vivo.current)mostrar({publica:Boolean(ficha),galeriaVacia,confirmado:aprobada&&!ficha&&galeriaVacia&&
        retiro.solicitud==='aprobada'&&retiro.privado&&retiro.bloqueado&&retiro.publico!==true&&retiro.verificado!==false});
    }catch(e){if(vivo.current)fallar(e.message);}
    finally{candado.current=false;if(vivo.current)esperar(false);}
  },[registro,solicitud,usuario,aprobada]);
  useEffect(()=>{let vigente=true;if(aprobada)Promise.resolve().then(()=>{if(vigente)comprobar();});return()=>{vigente=false;};},[aprobada,comprobar]);
  return <div className="grid justify-items-start gap-3">
    <button className="km-button" disabled={ocupado} onClick={comprobar}>{ocupado?'Comprobando retiro…':'Comprobar ficha pública'}</button>
    {resultado&&<p className="km-status" role={aprobada&&!resultado.confirmado?'alert':'status'}>
      {resultado.confirmado?'Retiro confirmado. Ficha privada, publicación bloqueada y galería ausente de la consulta sin sesión.'
        :resultado.publica?<>La ficha sigue visible para visitantes. {aprobada?'El retiro requiere revisión del responsable del sistema.':null}
          <a className="ml-2 underline" href={'#meliponario/'+registro}>Consultar ficha</a></>
          :aprobada?'La ficha está ausente. Falta confirmar el bloqueo de publicación o el retiro de la galería.':'Ficha ausente de la consulta pública.'}
    </p>}
    {error&&<p role="alert">{error}</p>}
  </div>;
}
