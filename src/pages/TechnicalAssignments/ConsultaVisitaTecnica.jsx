import { useEffect, useState } from 'react';
import { complementosVisita } from '../../features/technicalAssignments/complementosVisitaService';
import FichaTecnicaDetalle from './FichaTecnicaDetalle';
import './VisitasMonitoreo.css';

export default function ConsultaVisitaTecnica({ fila, user, ocupado = false, children, api = complementosVisita }) {
  const [revision, actualizar] = useState(0), [resultado, guardar] = useState(null);
  const [pestana, elegirPestana] = useState('respuestas');
  const actor = user.id, rol = Number(user.roleId), visita = fila.visita_tecnica_id;
  const asignacion = fila.asignacion_id, meliponario = fila.meliponario_id;
  const clave = [actor, rol, visita, asignacion, meliponario, revision].join(':');
  useEffect(() => {
    const abort = new AbortController(); let vigente = true;
    api.consultar({ actor, rol, visita, asignacion, meliponario }, { signal: abort.signal })
      .then(data => { if (vigente) guardar({ clave, data }); })
      .catch(error => { if (vigente && error.name !== 'AbortError') guardar({ clave, error: error.message }); });
    return () => { vigente = false; abort.abort(); };
  }, [api, actor, rol, visita, asignacion, meliponario, clave]);
  const actual = resultado?.clave === clave ? resultado : null;
  const refrescar = () => { if (!ocupado) actualizar(n => n + 1); };
  if (!actual) return <p role="status" className="vt-notice">Consultando la ficha y los registros de esta visita…</p>;
  if (actual.error) return <div className="vt-error" role="alert"><p>{actual.error}</p><button type="button" className="km-button" disabled={ocupado} onClick={refrescar}>Volver a consultar la visita</button></div>;
  return <div className="vt-consulta">
    <div className="vt-section-toolbar"><p>Información correspondiente a esta visita.</p><button type="button" className="km-button" disabled={ocupado} onClick={refrescar}>Actualizar ficha y evidencias</button></div>
    <FichaTecnicaDetalle detalle={actual.data} fila={fila} actualizar={refrescar} ocupado={ocupado} pestana={pestana} elegirPestana={elegirPestana}/>
    {children?.(actual.data)}
  </div>;
}
