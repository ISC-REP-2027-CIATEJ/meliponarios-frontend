import { useEffect, useState } from 'react';
import { complementosVisita } from '../../features/technicalAssignments/complementosVisitaService';
import { TIPOS_VISITA, tiposPermitidos } from '../../features/technicalAssignments/complementosVisitaModel.mjs';
import { formatoDatoFicha } from '../../features/technicalAssignments/fichaPresentacion.mjs';
import ConsultaVisitaTecnica from './ConsultaVisitaTecnica';
import { Asignar } from './VisitWorkflow';
import './VisitasMonitoreo.css';

export function HistorialMonitoreo({ registro, user, ocupado = false, api = complementosVisita }) {
  const [revision, actualizar] = useState(0), [resultado, guardar] = useState(null), [abierta, abrir] = useState(null);
  const clave = [user.id, registro.meliponario_id, revision].join(':');
  useEffect(() => {
    const abort = new AbortController(); let vigente = true;
    api.historial(user.id, registro.meliponario_id, { signal: abort.signal })
      .then(data => { if (vigente) guardar({ clave, data }); })
      .catch(error => { if (vigente && error.name !== 'AbortError') guardar({ clave, error: error.message }); });
    return () => { vigente = false; abort.abort(); };
  }, [api, user.id, registro.meliponario_id, clave]);
  const actual = resultado?.clave === clave ? resultado : null;
  return <section className="vt-history" aria-label={'Historial técnico de ' + registro.nombre}>
    <div className="vt-section-toolbar"><h4>Historial de visitas y monitoreo</h4><button className="km-button" type="button" disabled={ocupado} onClick={() => { abrir(null); actualizar(n => n + 1); }}>Actualizar historial</button></div>
    {!actual ? <p role="status">Consultando las visitas de este meliponario…</p> : actual.error ? <p role="alert" className="vt-error">{actual.error}</p>
      : <>{actual.data.aviso && <p className="vt-notice" role="status">{actual.data.aviso}</p>}{!actual.data.visitas.length ? <p className="vt-notice">Este meliponario aún no tiene visitas técnicas registradas.</p>
        : actual.data.visitas.map(fila => <article className="vt-history-card" data-aprobada={fila.estado_formulario === 'aprobada'} key={fila.asignacion_id}>
          <div className="vt-section-toolbar"><h4>{TIPOS_VISITA[fila.tipo_visita] || 'Visita técnica'}</h4><span className="km-tag">{fila.estado_formulario ? formatoDatoFicha(fila.estado_formulario) : 'Ficha pendiente de captura'}</span></div>
          <div className="vt-history-meta"><span>{fila.trabajador_nombre || 'Trabajador sin nombre disponible'}</span><span>Asignada: {formatoDatoFicha(fila.fecha_asignacion, 'fecha_asignacion')}</span><span>Asignación: {formatoDatoFicha(fila.estado_asignacion)}</span></div>
          {fila.motivo_asignacion && <p className="vt-history-motive">{fila.motivo_asignacion}</p>}
          {fila.fecha_aprobacion && <p className="vt-note">Aprobada: {formatoDatoFicha(fila.fecha_aprobacion, 'fecha_aprobacion')}</p>}
          {fila.visita_tecnica_id ? <>
            <button type="button" className="km-button" disabled={ocupado} aria-expanded={abierta === fila.asignacion_id} onClick={() => abrir(abierta === fila.asignacion_id ? null : fila.asignacion_id)}>{abierta === fila.asignacion_id ? 'Cerrar consulta de visita' : 'Consultar ficha, monitoreo y fotografías'}</button>
            {abierta === fila.asignacion_id && <ConsultaVisitaTecnica key={fila.visita_tecnica_id} fila={{ ...fila, meliponario_id: registro.meliponario_id, nombre_meliponario: registro.nombre, estado: fila.estado_formulario }} user={user} ocupado={ocupado} api={api}/>}
          </> : <p className="vt-note">{fila.estado_formulario && fila.estado_formulario !== 'borrador' ? 'La ficha de esta visita aún no está disponible para abrir desde el historial.' : 'La ficha estará disponible cuando el trabajador la envíe a revisión.'}</p>}
        </article>)}</>}
  </section>;
}

export default function SeguimientosPanel({ registros, user, ocupado, ejecutar }) {
  const [abierto, abrir] = useState(null), [asignando, asignar] = useState(null);
  return <div className="vt-followup">
    <p className="vt-notice">Consulta cada visita con su ficha y sus evidencias. Cuando no haya una asignación vigente, puedes asignar la siguiente visita; el trabajador programará su fecha y hora.</p>
    {registros.map(registro => {
      const tipos = tiposPermitidos(registro), posterior = registro.verificado_tecnicamente === true;
      return <article className="vt-followup-card" key={registro.meliponario_id}>
        <div className="vt-section-toolbar"><h3>{registro.nombre}</h3><span className="km-tag">{posterior ? 'Con ficha técnica aprobada' : 'Primera visita por completar'}</span></div>
        <p>{[registro.localidad, registro.zona_nombre].filter(Boolean).join(' · ')}</p>
        {registro.asignacion_activa_id && <p>Visita vigente: {TIPOS_VISITA[registro.tipo_visita_actual] || 'Visita técnica'}{registro.trabajador_actual ? ' · ' + registro.trabajador_actual : ''}</p>}
        <div className="flex flex-wrap gap-3">
          <button className="km-button" type="button" disabled={ocupado} aria-expanded={abierto === registro.meliponario_id} onClick={() => abrir(abierto === registro.meliponario_id ? null : registro.meliponario_id)}>{abierto === registro.meliponario_id ? 'Cerrar historial' : 'Ver visitas y monitoreos'}</button>
          {!!tipos.length && <button className="km-button km-button--primary" type="button" disabled={ocupado} aria-expanded={asignando === registro.meliponario_id} onClick={() => asignar(asignando === registro.meliponario_id ? null : registro.meliponario_id)}>{asignando === registro.meliponario_id ? 'Cerrar asignación' : posterior ? 'Asignar seguimiento o corrección' : 'Asignar primera visita'}</button>}
        </div>
        {asignando === registro.meliponario_id && !!tipos.length && <Asignar key={registro.meliponario_id} registro={registro} user={user} ocupado={ocupado} ejecutar={ejecutar}/>}
        {abierto === registro.meliponario_id && <HistorialMonitoreo key={registro.meliponario_id} registro={registro} user={user} ocupado={ocupado}/>}
      </article>;
    })}
  </div>;
}
