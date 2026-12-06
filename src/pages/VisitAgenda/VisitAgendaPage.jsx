import { useCallback, useEffect, useRef, useState } from 'react';
import { OwnerHeader } from '../../components/ClientNavigation';
import { supabase, comprobarConfiguracion } from '../../lib/supabase';
import { crearVisitasApi } from '../../features/visits/visitasApi.mjs';
import { avanzar, fechaVisible, instanteVisible, horaVisible, hoyMexico, ordenarAcontecimientos, rangoVisible, sumarDias, tiposVisita } from '../../features/visits/fechasVisita.mjs';
import AccessState from '../../components/AccessState';
import WorkspaceHeader from '../../components/WorkspaceHeader';
import { RecordFacts, RecordNote, RecordState } from '../../components/RecordDetails';
import '../FieldReviews/FieldReviewsPage.css';
import './VisitAgendaPage.css';

const api=crearVisitasApi(supabase);
const boton='km-button';
const primario='km-button km-button--primary';
const etiqueta=valor=>String(valor || 'Sin información').replaceAll('_',' ');
const fechaProgramada = (fecha, hora) => fecha ? fechaVisible(fecha) + ' · ' + horaVisible(hora) : 'Por programar';
const estadoAsignacion = estado => <RecordState label={etiqueta(estado)} tone={['cancelada', 'completada'].includes(estado) ? 'closed' : ''}/>;
const estadoFicha = estado => <RecordState label={etiqueta(estado)} tone={estado === 'correccion' ? 'pending' : ''}/>;

function useConsulta(cargar,version) {
  const [resultado,guardar]=useState(null);
  useEffect(()=>{
    let vigente=true;
    Promise.resolve().then(()=>{comprobarConfiguracion();return cargar();})
      .then(data=>{if(vigente)guardar({cargar,version,data});})
      .catch(error=>{if(vigente)guardar({cargar,version,error:error.message});});
    return ()=>{vigente=false;};
  },[cargar,version]);
  return resultado?.cargar===cargar && resultado.version===version ? resultado : {};
}
function Lectura({resultado,children}) {
  if(resultado.error)return <p role="alert" className="my-4 rounded-xl bg-[#fff0e5] p-4">{resultado.error}</p>;
  if(resultado.data===undefined)return <p role="status" className="my-4">Consultando visitas…</p>;
  return children(resultado.data);
}

export default function VisitAgendaPage({user,sessionReady,onLogout}) {
  const rol=Number(user?.roleId);
  return <div className="field-review km-with-nav">
    <OwnerHeader user={user} sessionReady={sessionReady} onLogout={onLogout}/>
    {sessionReady && [3,4,5].includes(rol) ? <Agenda key={user.id+':'+rol} user={user} rol={rol}/>
      : <AccessState user={user} ready={sessionReady} section="Agenda de visitas" required="La agenda está disponible para Clientes, trabajadores de campo y coordinadores."/>}
  </div>;
}
function Agenda({user,rol}) {
  const [seccion,cambiarSeccion]=useState('calendario');
  const [vista,cambiarVista]=useState('mes');
  const [fecha,cambiarFecha]=useState(hoyMexico);
  const [version,actualizar]=useState(0);
  const [busqueda,buscar]=useState('');
  const [evento,abrirEvento]=useState(null);
  const [programar,abrirProgramacion]=useState(null);
  const [aviso,avisar]=useState('');
  const detalle = useRef(null);
  const origen = useRef(null);
  useEffect(() => { if (evento) detalle.current?.focus(); }, [evento]);
  function verEvento(event, visita) { origen.current = event.currentTarget; abrirEvento(visita); }
  function cerrarEvento() { abrirEvento(null); origen.current?.focus(); }
  const rango=rangoVisible(fecha,vista==='semana'?'semana':'mes');
  const calendario=useConsulta(useCallback(()=>api.calendario(user.id,rol,rango.inicio,rango.fin),[user.id,rol,rango.inicio,rango.fin]),version);
  const asignadas=useConsulta(useCallback(()=>rol===4?api.asignadas(user.id):Promise.resolve([]),[user.id,rol]),version);
  const editable = evento && asignadas.data?.find(visita => visita.id === evento.id);
  function refrescar() {abrirEvento(null);actualizar(n=>n+1);}
  function guardarProgramacion(mensaje) {abrirProgramacion(null);avisar(mensaje);refrescar();}
  function mover(pasos) {abrirEvento(null);cambiarFecha(f=>avanzar(f,pasos,vista==='semana'?'semana':'mes'));}
  const filtrar=filas=>filas.filter(v=>[v.nombre,v.localidad,v.trabajador].filter(Boolean).join(' ').toLocaleLowerCase('es-MX').includes(busqueda.trim().toLocaleLowerCase('es-MX')));
  return <main className="km-container km-workspace">
    <WorkspaceHeader title={rol===5?'Visitas a mis meliponarios':'Agenda de visitas'}
      description={rol===4?'Organiza el día y la hora de tus visitas asignadas.':'Consulta las visitas y su programación.'}>
      <button className={boton} onClick={refrescar}>Actualizar agenda</button>
    </WorkspaceHeader>
    <nav className="km-tab-strip km-workspace-bar" aria-label="Vistas de visitas">
      <button className={seccion==='calendario'?primario:boton} aria-pressed={seccion==='calendario'} onClick={()=>{cambiarSeccion('calendario');abrirEvento(null);}}>Calendario</button>
      {rol===4 && <button className={seccion==='asignadas'?primario:boton} aria-pressed={seccion==='asignadas'} onClick={()=>cambiarSeccion('asignadas')}>Mis asignaciones</button>}
      {rol===3 && <button className={seccion==='historial'?primario:boton} aria-pressed={seccion==='historial'} onClick={()=>cambiarSeccion('historial')}>Historial por meliponario</button>}
    </nav>
    {aviso && <p role="status" className="mb-4 rounded-xl bg-soft p-4">{aviso}</p>}
    {seccion==='historial' ? <Historial user={user} version={version} inicialRegistro={evento?.registro}/> : <section className="km-panel km-inset">
      <label className="mb-4 block text-sm font-semibold">Buscar meliponario{rol===3?' o trabajador':''}
        <input className="review-field mt-2" type="search" value={busqueda} onChange={e=>buscar(e.target.value)}/></label>
      {seccion==='asignadas' ? <Asignadas resultado={asignadas} filtrar={filtrar} abrir={abrirProgramacion}/> : <>
        <div className="visitas-toolbar"><div className="flex flex-wrap gap-2">
          <button className={boton} onClick={()=>mover(-1)}>Anterior</button>
          <button className={boton} onClick={()=>{abrirEvento(null);cambiarFecha(hoyMexico());}}>Hoy</button>
          <button className={boton} onClick={()=>mover(1)}>Siguiente</button></div>
          <h2 className="font-bold">{fechaVisible(rango.inicio)} – {fechaVisible(rango.fin)}</h2>
          <div className="flex flex-wrap gap-2">{[['mes','Mes'],['semana','Semana'],['lista','Lista']].map(([valor,nombre])=><button key={valor} className={vista===valor?primario:boton} aria-pressed={vista===valor} onClick={()=>{abrirEvento(null);cambiarVista(valor);}}>{nombre}</button>)}</div></div>
        <Lectura resultado={calendario}>{filas=>{
          const visibles=filtrar(filas);
          return <>
            {!visibles.length && <p className="my-4 rounded-xl bg-soft p-4">No hay visitas programadas en este intervalo. Las visitas aparecen cuando el trabajador guarda una fecha.</p>}
            {vista!=='lista' && <div className={'visitas-grid visitas-grid--'+vista}>
              {['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map(d=><div className="visitas-dia-semana" key={d}>{d}</div>)}
              {Array.from({length:vista==='semana'?7:42},(_,i)=>sumarDias(rango.inicio,i)).map(d=><div className="visitas-dia" key={d}>
                <span className={d===hoyMexico()?'visitas-hoy':''}>{Number(d.slice(-2))}</span>
                {visibles.filter(v=>v.fecha===d).map(v=><button key={v.id} className="visitas-evento" onClick={event=>verEvento(event,v)}><strong>{v.nombre}</strong><span>{horaVisible(v.hora)}</span></button>)}
              </div>)}
            </div>}
            <div className={vista==='lista'?'grid gap-3':'visitas-lista-movil'}>{visibles.map(v=><button className="km-record-inset p-4 text-left" key={v.id} onClick={event=>verEvento(event,v)}>
              <strong>{v.nombre}</strong><span className="block">{fechaProgramada(v.fecha, v.hora)}</span>
              <span className="block text-sm">{tiposVisita[v.tipo] || etiqueta(v.tipo)}{v.trabajador?' · '+v.trabajador:''}</span>
            </button>)}</div>
          </>;
        }}</Lectura>
        {evento && <article className="km-record-inset mt-5 grid gap-3 p-5" aria-label="Detalle de visita">
          <h3 ref={detalle} tabIndex={-1} className="text-xl font-bold">{evento.nombre}</h3>
          <p>{tiposVisita[evento.tipo] || etiqueta(evento.tipo)}</p>
          <RecordFacts items={[
            ['Fecha y hora de la visita (CDMX)', fechaProgramada(evento.fecha, evento.hora), true],
            ['Ubicación', evento.localidad || null], ['Responsable', evento.trabajador || (rol === 4 ? 'Tú' : null)],
            ['Estado de la asignación', estadoAsignacion(evento.estado)],
            ...(rol !== 5 ? [['Estado de la ficha técnica', estadoFicha(evento.formulario)]] : []),
          ]}/>
          <RecordNote title="Motivo de asignación">{evento.motivo}</RecordNote>
          <div className="km-work-actions">
            <button className={boton} onClick={cerrarEvento}>Cerrar detalle</button>
            {rol===3 && <button className={boton} onClick={()=>cambiarSeccion('historial')}>Consultar historial</button>}
            {editable && <button className={primario} onClick={()=>abrirProgramacion(editable)}>Cambiar programación</button>}
          </div>
        </article>}
      </>}
    </section>}
    {programar && <Programar user={user} visita={programar} cerrar={()=>abrirProgramacion(null)} guardado={guardarProgramacion}/>}
  </main>;
}
function Asignadas({resultado,filtrar,abrir}) {
  const [filtro,cambiar]=useState('sin-fecha');
  return <><h2 className="mb-4 text-xl font-bold">Mis visitas asignadas</h2>
    <div className="mb-4 flex flex-wrap gap-2">{[['sin-fecha','Por programar'],['programadas','Con fecha'],['correcciones','Con correcciones']].map(([id,nombre])=>
      <button key={id} className={filtro===id?primario:boton} aria-pressed={filtro===id} onClick={()=>cambiar(id)}>{nombre}</button>)}</div>
    <Lectura resultado={resultado}>{filas=>{
      const visibles=filtrar(filas).filter(v=>filtro==='sin-fecha'?!v.fecha:filtro==='programadas'?Boolean(v.fecha):Boolean(v.correccion));
      return <div className="grid gap-4">{!visibles.length && <p>No hay visitas en esta sección.</p>}{visibles.map(v=><article className="km-record-inset grid gap-3 p-5" key={v.id}>
        <h3 className="text-lg font-bold">{v.nombre}</h3><p>{tiposVisita[v.tipo] || etiqueta(v.tipo)}</p>
        <RecordFacts items={[
          ['Fecha y hora (CDMX)', fechaProgramada(v.fecha, v.hora), true], ['Ubicación', v.localidad || null],
          ['Estado de la ficha técnica', estadoFicha(v.formulario)],
        ]}/>
        <RecordNote title="Motivo de asignación">{v.motivo}</RecordNote>
        <RecordNote title="Corrección solicitada">{v.correccion}</RecordNote>
        <button className={primario+' justify-self-start'} onClick={()=>abrir(v)}>{v.fecha?'Cambiar programación':'Programar visita'}</button>
      </article>)}</div>;
    }}</Lectura>
  </>;
}
function Historial({user,version,inicialRegistro}) {
  const [registro,elegir]=useState(inicialRegistro || '');
  const registros=useConsulta(useCallback(()=>api.registrosCoordinador(user.id),[user.id]),version);
  const visitas=useConsulta(useCallback(()=>registro?api.visitasAnteriores(user.id,registro):Promise.resolve([]),[user.id,registro]),version);
  const horarios=useConsulta(useCallback(()=>registro?api.horarios(user.id,registro):Promise.resolve([]),[user.id,registro]),version);
  return <section className="km-panel km-inset">
    <h2 className="text-xl font-bold">Historial por meliponario</h2>
    <Lectura resultado={registros}>{filas=><label className="my-4 block text-sm font-semibold">Meliponario
      <select className="review-field mt-2" value={registro} onChange={e=>elegir(e.target.value)}><option value="">Selecciona un meliponario</option>
        {filas.map(r=><option key={r.id} value={r.id}>{r.nombre}{r.localidad?' · '+r.localidad:''}</option>)}</select>
    </label>}</Lectura>
    {registro && <section>
      <h3 className="my-4 text-lg font-bold">Historial de visitas técnicas</h3>
      {visitas.error && <p role="alert" className="km-status my-3">No se pudo consultar el historial de asignaciones. {visitas.error}</p>}
      {horarios.error && <p role="alert" className="km-status my-3">No se pudieron consultar los cambios de programación. {horarios.error}</p>}
      {(!visitas.data && !visitas.error || !horarios.data && !horarios.error)
        ? <p role="status">Cargando historial…</p>
        : <Cronologia asignaciones={visitas.data || []} horarios={horarios.data || []} parcial={Boolean(visitas.error || horarios.error)}/>}
    </section>}
  </section>;
}

function Cronologia({ asignaciones, horarios, parcial }) {
  const hechos = asignaciones.flatMap(v => [
    { clave: v.id + ':alta', instante: v.fecha, titulo: 'Asignación registrada', visita: v, nota: v.motivo, asignacion: true },
    ...(v.enviada ? [{ clave: v.id + ':envio', instante: v.enviada, titulo: 'Ficha enviada', visita: v }] : []),
    ...(v.aprobada ? [{ clave: v.id + ':aprobacion', instante: v.aprobada, titulo: 'Ficha aprobada', visita: v }] : []),
  ]);
  horarios.forEach((v, i) => hechos.push({
    clave: v.id + ':hora:' + i, instante: v.cambio, titulo: v.anterior ? 'Cambio de programación' : 'Programación registrada',
    visita: v, nota: v.motivo, horario: true,
  }));
  if (!hechos.length) return parcial ? null : <p>Este meliponario todavía no tiene acontecimientos registrados.</p>;
  const { conFecha, sinFecha } = ordenarAcontecimientos(hechos, 'instante');
  const presentar = hecho => {
    const v = hecho.visita;
    return <li className="km-record-inset grid gap-3 p-4" key={hecho.clave}>
      <div><h4 className="font-bold">{hecho.titulo}</h4><p className="text-sm text-muted">{tiposVisita[v.tipo] || etiqueta(v.tipo)}</p></div>
      <RecordFacts items={[
        ['Registro del acontecimiento (CDMX)', instanteVisible(hecho.instante), true],
        ['Responsable de la visita', v.trabajador || null],
        ...(hecho.asignacion ? [['Estado de la asignación', estadoAsignacion(v.estado)], ['Estado de la ficha técnica', estadoFicha(v.formulario)]] : []),
        ...(hecho.horario ? [
          ['Programación anterior', v.anterior ? fechaProgramada(v.anterior, v.horaAnterior) : 'Sin fecha anterior registrada'],
          ['Programación nueva', v.fecha ? fechaProgramada(v.fecha, v.hora) : 'Sin fecha registrada'],
          ...(v.actor ? [['Registró la programación', v.actor]] : []),
        ] : []),
      ]}/>
      <RecordNote title={hecho.horario ? 'Motivo de programación' : 'Motivo de asignación'}>{hecho.nota}</RecordNote>
    </li>;
  };
  return <>
    {!!conFecha.length && <ol className="km-timeline">{conFecha.map(presentar)}</ol>}
    {!!sinFecha.length && <><h4 className="my-4 font-bold">Acontecimientos sin fecha de registro</h4><ul className="km-timeline">{sinFecha.map(presentar)}</ul></>}
  </>;
}

function Programar({user,visita,cerrar,guardado}) {
  const [fechaInicial] = useState(() => visita.fecha || hoyMexico());
  const horaInicial = visita.hora?.slice(0,5) || '';
  const [fecha,elegirFecha]=useState(fechaInicial);
  const [hora,elegirHora]=useState(horaInicial);
  const [motivo,escribir]=useState('');
  const [ocupado,esperar]=useState(false);
  const [incierto,marcar]=useState(false);
  const [error,fallar]=useState('');
  const [confirmar, mostrarConfirmacion] = useState(false);
  const [descartar, mostrarDescarte] = useState(false);
  const hayCambios = fecha !== fechaInicial || hora !== horaInicial || Boolean(motivo);
  const dialogo=useRef(null);
  const candado=useRef(false);
  useEffect(()=>{
    const d=dialogo.current, origen=document.activeElement;
    d.showModal();
    return()=>{if(d.open)d.close(); if (origen?.isConnected && document.activeElement === document.body) origen.focus();};
  },[]);
  function salir() {
    if(candado.current)return;
    if (descartar) { mostrarDescarte(false); return; }
    if (confirmar) { mostrarConfirmacion(false); return; }
    if (hayCambios || incierto) { mostrarDescarte(true); return; }
    cerrar();
  }
  useEffect(()=>{
    if (!(hayCambios || ocupado || incierto)) return;
    const proteger=e=>{e.preventDefault();if(e.type==='beforeunload')e.returnValue='';};
    window.addEventListener('beforeunload',proteger);
    window.addEventListener('kaabmap:before-owner-leave',proteger);
    return()=>{window.removeEventListener('beforeunload',proteger);window.removeEventListener('kaabmap:before-owner-leave',proteger);};
  },[hayCambios, ocupado, incierto]);
  async function ejecutar(comprobar) {
    if(candado.current || (!comprobar && incierto))return;
    candado.current=true;esperar(true);fallar('');
    try{
      if(comprobar){
        const filas=await api.asignadas(user.id);
        const actual=filas.find(f=>f.id===visita.id);
        if(!actual)throw new Error('La visita ya no aparece en tus asignaciones activas. Cierra y actualiza la agenda.');
        if(actual.fecha===fecha && (actual.hora?.slice(0,5)||'')===hora){guardado('Programación comprobada.');return;}
        marcar(false);fallar('La fecha guardada es '+fechaVisible(actual.fecha)+' · '+horaVisible(actual.hora)+'. Revisa tu selección antes de guardar.');
      }else{
        await api.programar(user.id,visita.id,fecha,hora,motivo);
        guardado('Programación guardada.');
      }
    }catch(e){fallar(e.message);if(e.incierto)marcar(true);}
    finally{candado.current=false;esperar(false);}
  }
  return <dialog className="km-dialog" ref={dialogo} aria-labelledby="programar-visita-titulo" onCancel={e=>{e.preventDefault();salir();}}>
    <form onSubmit={e=>{e.preventDefault(); if (descartar) return; if (confirmar) void ejecutar(false); else mostrarConfirmacion(true);}} className="grid gap-4">
      <h2 id="programar-visita-titulo" className="text-2xl font-bold">{visita.fecha?'Cambiar programación':'Programar visita'}</h2>
      <p className="font-semibold">{visita.nombre}</p>
      <RecordFacts items={[
        ['Ubicación', visita.localidad || null],
        ['Programación actual (CDMX)', fechaProgramada(visita.fecha, visita.hora), true],
        ...(confirmar ? [['Programación propuesta (CDMX)', fechaProgramada(fecha, hora), true]] : []),
      ]}/>
      {confirmar && <RecordNote title="Motivo de programación">{motivo}</RecordNote>}
      {descartar ? <>
        <p role="status">Tienes cambios sin guardar. ¿Quieres descartarlos?</p>
        <div className="km-work-actions">
          <button type="button" className={boton} onClick={()=>mostrarDescarte(false)}>Seguir editando</button>
          <button type="button" className={boton} onClick={cerrar}>Descartar cambios</button>
        </div>
      </> : <>
      {!confirmar && <>
      <label>Fecha de visita<input autoFocus className="review-field mt-2" type="date" required min={hoyMexico()} value={fecha} disabled={ocupado||incierto} onChange={e=>elegirFecha(e.target.value)}/></label>
      <label>Hora opcional<input className="review-field mt-2" type="time" value={hora} disabled={ocupado||incierto} onChange={e=>elegirHora(e.target.value)}/></label>
      <label>Motivo del cambio, opcional<textarea className="review-field mt-2" minLength={10} maxLength={1000} value={motivo} disabled={ocupado||incierto} onChange={e=>escribir(e.target.value)}/></label>
      </>}
      {error && <p role="alert" className="text-[#944c32]">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={boton} disabled={ocupado || (confirmar && incierto)} onClick={salir}>{confirmar ? 'Volver a editar' : 'Cerrar'}</button>
        {incierto && <button type="button" className={boton} disabled={ocupado} onClick={()=>ejecutar(true)}>Comprobar programación</button>}
        <button className={primario} disabled={ocupado||incierto}>{ocupado?'Guardando…':confirmar?'Confirmar programación':'Revisar programación'}</button>
      </div>
      </>}
    </form>
  </dialog>;
}
