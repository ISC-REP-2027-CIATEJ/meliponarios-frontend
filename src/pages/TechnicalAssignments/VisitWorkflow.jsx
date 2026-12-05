import ConsultaVisitaTecnica from './ConsultaVisitaTecnica';
import WorkspaceHeader from '../../components/WorkspaceHeader';
import { RecordFacts, RecordNote, RecordState } from '../../components/RecordDetails';
import { fechaVisible } from '../../features/visits/fechasVisita.mjs';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { comprobarConfiguracion, supabase } from '../../lib/supabase';
import { servicioEquipos } from '../../features/territory/territoryService';
import { crearFlujoVisitas } from '../../features/technicalAssignments/visitWorkflow.mjs';
import { obtenerFichaPublica } from '../../features/publicMeliponarios/publicService';
import { TIPOS_VISITA, tiposPermitidos } from '../../features/technicalAssignments/complementosVisitaModel.mjs';
import { etiquetasPersonal } from '../../features/territory/workTeamModel.mjs';

const flujo = crearFlujoVisitas(supabase);
const boton = 'km-button';
const primario = 'km-button km-button--primary';
const panel = 'km-panel km-inset grid gap-4';
const titulo = valor => String(valor ?? '').replaceAll('_', ' ');
const fecha = valor => valor ? String(valor).slice(0, 10) : '';

function useLectura(cargar, revision = 0) {
  const [resultado, actualizar] = useState(null);
  useEffect(() => {
    let vigente = true;
    Promise.resolve().then(() => { comprobarConfiguracion(); return cargar(); })
      .then(data => { if (vigente) actualizar({ cargar, revision, data }); })
      .catch(error => { if (vigente) actualizar({ cargar, revision, error: error.message }); });
    return () => { vigente = false; };
  }, [cargar, revision]);
  return resultado?.cargar === cargar && resultado.revision === revision ? resultado : {};
}

function Lectura({ resultado, children }) {
  if (resultado.error) return <p role="alert">{resultado.error}</p>;
  if (resultado.data === undefined) return <p role="status">Consultando registros…</p>;
  return children(resultado.data);
}

function ConfirmacionVisita({ titulo, texto, cancelar, confirmar, ocupado }) {
  const dialogo = useRef(null);
  const id = useId();
  useEffect(() => {
    const elemento = dialogo.current;
    const origen = document.activeElement;
    elemento.showModal();
    return () => {
      if (elemento.open) elemento.close();
      if (origen?.isConnected && document.activeElement === document.body) origen.focus();
    };
  }, []);
  return <dialog ref={dialogo} className="km-dialog" aria-labelledby={id} aria-describedby={id + '-descripcion'}
    onCancel={event => { event.preventDefault(); if (!ocupado) cancelar(); }}>
    <h2 id={id} className="km-section-title">{titulo}</h2>
    <p id={id + '-descripcion'} className="my-4">{texto}</p>
    <div className="flex flex-wrap justify-end gap-2">
      <button type="button" autoFocus className={boton} disabled={ocupado} onClick={cancelar}>Cancelar</button>
      <button type="button" className={primario} disabled={ocupado} onClick={confirmar}>{ocupado ? 'Guardando…' : 'Confirmar'}</button>
    </div>
  </dialog>;
}

export function Asignar({ registro, user, ocupado, ejecutar }) {
  const permitidos = Object.hasOwn(registro, 'verificado_tecnicamente') ? tiposPermitidos(registro) : ['levantamiento_tecnico'];
  const [tipo, setTipo] = useState(() => permitidos[0] || '');
  const [equipo, setEquipo] = useState('');
  const [trabajador, setTrabajador] = useState('');
  const [motivo, setMotivo] = useState('');
  const [confirmacion, setConfirmacion] = useState(null);
  const equipos = useLectura(useCallback(async () => {
    const { grupos } = await servicioEquipos().directorio(user.id);
    return grupos.filter(g => g.activo && g.zona_id === registro.zona_id && g.coordinador_id === user.id);
  }, [registro.zona_id, user.id]));
  const personas = useLectura(useCallback(() => equipo
    ? flujo.trabajadores(registro.meliponario_id, equipo) : [], [registro.meliponario_id, equipo]));
  const grupo = equipos.data?.find(g => g.id === equipo);
  const persona = personas.data?.find(p => p.usuario_id === trabajador);
  const etiqueta = etiquetasPersonal(personas.data || []);
  const longitudMotivo = Array.from(motivo.trim()).length;
  const valido = grupo && persona && permitidos.includes(tipo) && longitudMotivo >= 10 && longitudMotivo <= 1000;
  function enviar(e) {
    e.preventDefault();
    if (ocupado || !valido) return;
    setConfirmacion({ texto: TIPOS_VISITA[tipo] + ' en ' + registro.nombre + ' · ' + etiqueta(persona) + ' · ' + grupo.nombre + '.',
      ejecutar: () => flujo.asignar(registro.meliponario_id, equipo, trabajador, motivo, tipo) });
  }
  return <><form onSubmit={enviar} className="grid gap-3"><fieldset disabled={ocupado} className="grid gap-3"><Lectura resultado={equipos}>{grupos => <label>Equipo de {registro.zona_nombre || 'la zona del meliponario'}
    <select className="review-field" required value={equipo} onChange={e => { setEquipo(e.target.value); setTrabajador(''); }}>
      <option value="">{grupos.length ? 'Selecciona tu equipo' : 'Sin equipos activos para esta zona'}</option>
      {grupos.map(g => <option key={g.id} value={g.id}>{g.nombre}</option>)}</select></label>}</Lectura>
    {equipo && <Lectura resultado={personas}>{filas => <label>Trabajador de campo
      <select className="review-field" required value={trabajador} onChange={e => setTrabajador(e.target.value)}>
        <option value="">{filas.length ? 'Selecciona un trabajador' : 'Sin trabajadores elegibles en este equipo y zona'}</option>
        {filas.map(p => <option key={p.usuario_id} value={p.usuario_id}>{etiqueta(p)}</option>)}</select></label>}</Lectura>}
    <label>Tipo de visita<select className="review-field" required value={tipo} onChange={e => setTipo(e.target.value)}>{permitidos.map(t => <option key={t} value={t}>{TIPOS_VISITA[t]}</option>)}</select></label>
    <label>Motivo de la visita<textarea required minLength={10} maxLength={1000} className="review-field" value={motivo} onChange={e => setMotivo(e.target.value)}/></label>
    <p className="vt-note">La lista incluye a las personas que pueden realizar esta visita. La persona asignada programa la fecha y la hora.</p>
    <p className="vt-note">Motivo de 10 a 1000 caracteres.</p>
    <button className={primario} disabled={ocupado || !valido}>Revisar asignación</button></fieldset></form>
    {confirmacion && <ConfirmacionVisita titulo="Confirmar asignación de visita" texto={confirmacion.texto}
      cancelar={() => setConfirmacion(null)} ocupado={ocupado} confirmar={() =>
        ejecutar(confirmacion.ejecutar, 'Visita asignada. El trabajador puede actualizar su bandeja en la app.')}/>}
  </>;
}

export function Revision({ fila, user, ocupado, ejecutar }) {
  const visita = fila.visita_tecnica_id;
  const [comentario, setComentario] = useState('');
  const [confirmacion, setConfirmacion] = useState(null);
  const longitudComentario = Array.from(comentario.trim()).length;
  const comentarioValido = longitudComentario >= 10 && longitudComentario <= 2000;
  const resolver = decision => {
    const aprobar = decision === 'aprobar';
    if (!comentarioValido) return;
    setConfirmacion({ titulo: aprobar ? 'Aprobar ficha técnica' : 'Solicitar corrección',
      texto: aprobar ? 'Se comprobará si la ficha reúne las condiciones para publicarse.' : 'La ficha volverá al trabajador con el comentario escrito.',
      ejecutar: () => ejecutar(() => flujo.resolver(visita, decision, comentario), aprobar ? 'Ficha técnica aprobada.' : 'Ficha devuelta para corrección.',
        aprobar ? { id: fila.meliponario_id, nombre: fila.nombre_meliponario } : null) });
  };
  return <ConsultaVisitaTecnica fila={fila} user={user} ocupado={ocupado}>{detalle => <div className="grid gap-4">
    {detalle.ficha.visita.estado !== fila.estado && <p className="vt-notice" role="status">El estado de esta ficha cambió. Actualiza la bandeja antes de continuar con la revisión.</p>}
    {fila.estado === 'enviada' && detalle.ficha.visita.estado === 'enviada' && <button className={primario} disabled={ocupado || !detalle.completa} onClick={() => {
      setConfirmacion({ titulo: 'Tomar revisión', texto: 'Solicitarás la revisión de esta ficha técnica para tu cuenta.',
        ejecutar: () => ejecutar(() => flujo.tomar(visita), 'Revisión tomada. Abre la ficha en revisión para resolverla.') });
    }}>Tomar revisión</button>}
    {fila.estado === 'en_revision' && detalle.ficha.visita.estado === 'en_revision' && (detalle.ficha.visita.revisor_id === user.id ? <section className="ft-review-actions"><h4>Resultado de la revisión</h4><label>Comentario al trabajador (obligatorio)<textarea className="review-field" required minLength={10} maxLength={2000} value={comentario} onChange={e => setComentario(e.target.value)}/></label>
      <p className="vt-note">Escribe de 10 a 2000 caracteres, tanto para aprobar como para solicitar una corrección.</p>
      <div className="flex flex-wrap gap-3"><button className={boton} disabled={ocupado || !detalle.completa || !comentarioValido} onClick={() => resolver('solicitar_correccion')}>Solicitar corrección</button>
      <button className={primario} disabled={ocupado || !detalle.completa || !comentarioValido} onClick={() => resolver('aprobar')}>Aprobar ficha técnica</button></div></section> : <p className="vt-notice">Esta ficha está en revisión por otra persona.</p>)}
    {confirmacion && <ConfirmacionVisita titulo={confirmacion.titulo} texto={confirmacion.texto}
      cancelar={() => setConfirmacion(null)} ocupado={ocupado} confirmar={confirmacion.ejecutar}/>}
  </div>}</ConsultaVisitaTecnica>;
}

export function Publicacion({ registro }) {
  const [intento, setIntento] = useState(0);
  const resultado = useLectura(useCallback(() => obtenerFichaPublica(registro.id), [registro]), intento);
  return <section className={panel} aria-label="Resultado público"><h2 className="font-bold">{registro.nombre}</h2>
    <Lectura resultado={resultado}>{ficha => ficha
      ? <a className={primario} href={'#meliponario/' + registro.id}>Visible sin sesión · Abrir ficha pública</a>
      : <p>La ficha todavía no aparece en la consulta pública. Revisa el teléfono de contacto, el GPS y el estado operativo.</p>}</Lectura>
    <button className={boton} onClick={() => setIntento(n => n + 1)}>Volver a comprobar visibilidad</button></section>;
}

export default function VisitWorkflow({ user }) {
  const [version, refrescar] = useState(0);
  const [buscar, setBuscar] = useState('');
  const [pagina, setPagina] = useState(0);
  const [abierta, abrir] = useState(null);
  const resultado = useLectura(flujo.visitasPropias, version);
  return <main className="km-container km-workspace">
    <WorkspaceHeader title="Mis visitas de campo" description="Consulta las visitas asignadas a tu cuenta. Para capturar o corregir una ficha, usa la aplicación de campo con la misma cuenta.">
      <button className={boton} onClick={() => { abrir(null); setPagina(0); refrescar(v => v + 1); }}>Actualizar bandeja</button>
    </WorkspaceHeader>
    <section className={panel}><h2 className="text-xl font-bold">Meliponarios asignados</h2>
      <label>Buscar meliponario<input className="review-field" type="search" value={buscar} onChange={e => { setBuscar(e.target.value); setPagina(0); }}/></label>
      <Lectura resultado={resultado}>{filas => {
        const encontradas = filas.filter(f => [f.nombre, f.nombre_meliponario, f.localidad, f.localidad_nombre].filter(Boolean).join(' ').toLocaleLowerCase('es-MX').includes(buscar.trim().toLocaleLowerCase('es-MX')));
        const ultima = Math.max(0, Math.ceil(encontradas.length / 12) - 1);
        const actual = Math.min(pagina, ultima);
        return <>{!encontradas.length && <p>{buscar ? 'Sin coincidencias.' : 'No hay visitas asignadas para tu cuenta y cobertura actuales.'}</p>}
          {encontradas.slice(actual * 12, actual * 12 + 12).map(f => <article className="km-record-inset grid gap-3 p-5" key={f.asignacion_id}>
            <h3 className="text-lg font-bold">{f.nombre || f.nombre_meliponario}</h3>
            <RecordFacts items={[
              ['Ubicación', [f.localidad || f.localidad_nombre, f.zona_nombre].filter(Boolean).join(' · ') || null],
              ['Fecha registrada de la visita', fechaVisible(fecha(f.fecha_visita)), true],
              ['Tipo de visita', TIPOS_VISITA[f.tipo_visita] || titulo(f.tipo_visita) || null],
              ['Estado de la ficha técnica', <RecordState key="ficha" label={titulo(f.estado_formulario) || 'Pendiente de captura'}/>],
            ]}/>
            <RecordNote title="Motivo de asignación">{f.motivo_asignacion}</RecordNote>
            <RecordNote title="Corrección solicitada">{f.comentario_correccion}</RecordNote>
            {f.visita_tecnica_id && user?.id && <><button type="button" className={boton} aria-expanded={abierta === f.asignacion_id} onClick={() => abrir(abierta === f.asignacion_id ? null : f.asignacion_id)}>{abierta === f.asignacion_id ? 'Cerrar ficha de visita' : 'Ver ficha, monitoreo y fotografías'}</button>
              {abierta === f.asignacion_id && <ConsultaVisitaTecnica key={f.visita_tecnica_id} fila={f} user={user}/>}</>}
          </article>)}
          {ultima > 0 && <div className="flex items-center gap-3">
            <button className={boton} disabled={!actual} onClick={() => setPagina(actual-1)}>Anterior</button>
            <span>{actual+1} de {ultima+1}</span><button className={boton} disabled={actual === ultima} onClick={() => setPagina(actual+1)}>Siguiente</button>
          </div>}
        </>;
      }}</Lectura>
    </section>
  </main>;
}
