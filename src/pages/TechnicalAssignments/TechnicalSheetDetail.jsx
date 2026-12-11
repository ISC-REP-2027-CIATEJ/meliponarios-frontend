import { useState } from 'react';
import { RecordFacts, RecordState } from '../../components/RecordDetails';
import Icon from '../Explore/Icon';
import { etiquetaFicha, formatoDatoFicha, limpiarFicha } from '../../features/technicalAssignments/technicalSheetPresentation.mjs';
import { CAMPOS_MONITOREO, TIPOS_VISITA } from '../../features/technicalAssignments/visitSupplementsModel.mjs';
import GaleriaEvidencias from './EvidenceGallery';
import './TechnicalSheetDetail.css';

function Dato({ valor, clave = '', nivel = 0 }) {
  if (Array.isArray(valor)) {
    if (!valor.length) return <span className="ft-muted">Sin registros</span>;
    const simples = valor.every(v => v === null || typeof v !== 'object');
    return simples ? <ul className="ft-options" role="list">{valor.map((v, i) =>
      <li key={i}>{formatoDatoFicha(v, clave)}</li>)}</ul>
      : <div className="ft-collection">{valor.map((v, i) =>
        <article className="ft-item" key={i}><Dato valor={v} clave={clave} nivel={nivel + 1}/></article>)}</div>;
  }
  if (valor && typeof valor === 'object') {
    const entries = Object.entries(valor);
    if (!entries.length) return <span className="ft-muted">Sin información para mostrar</span>;
    return <dl className={nivel ? 'ft-fields ft-fields--nested' : 'ft-fields'}>{entries.map(([key, v]) =>
      <div className={v && typeof v === 'object' ? 'ft-field ft-field--wide' : 'ft-field'} key={key}>
        <dt>{etiquetaFicha(key)}</dt><dd><Dato valor={v} clave={key} nivel={nivel + 1}/></dd>
      </div>)}</dl>;
  }
  return <span className={valor === null || valor === '' ? 'ft-muted' : undefined}>{formatoDatoFicha(valor, clave)}</span>;
}

export default function FichaTecnicaDetalle({ detalle, fila, actualizar = () => {}, ocupado = false, pestana, elegirPestana }) {
  const [pestanaLocal, elegirLocal] = useState('respuestas');
  const tab = pestana ?? pestanaLocal, setTab = elegirPestana || elegirLocal;
  const ficha = limpiarFicha(detalle.ficha);
  const respuestas = limpiarFicha(detalle.respuestas);
  const visita = ficha?.visita || ficha?.formulario || ficha || {};
  const datos = [
    ['Tipo de visita', TIPOS_VISITA[fila.tipo_visita] || 'Visita técnica'],
    ['Trabajador de campo', fila.trabajadorNombre || fila.trabajador_nombre || 'Nombre no disponible'],
    ['Fecha de la visita', visita.fecha_visita ? formatoDatoFicha(visita.fecha_visita, 'fecha_visita') : 'Sin fecha registrada', true],
    ['Enviada el', visita.fecha_envio ? formatoDatoFicha(visita.fecha_envio, 'fecha_envio') : 'Sin fecha de envío'],
    ['Estado de la ficha técnica', <RecordState key="ficha" label={formatoDatoFicha(visita.estado || fila.estado)}/>],
    ...(fila.estado_asignacion ? [['Estado de la asignación', <RecordState key="asignacion" label={formatoDatoFicha(fila.estado_asignacion)}/>]] : []),
  ];
  return <section className="ft-detail" aria-label="Información de la ficha técnica">
    <header className="ft-summary">
      <span className="km-icon-tile"><Icon name="records" size={23}/></span>
      <div className="ft-summary-title"><p className="ft-eyebrow">Revisión de campo</p>
        <h4>Ficha técnica del meliponario</h4></div>
    </header>
    <RecordFacts items={datos}/>
    <nav className="ft-tabs" aria-label="Secciones de la ficha técnica">
      <button type="button" className="km-button" aria-pressed={tab === 'respuestas'} onClick={() => setTab('respuestas')}><Icon name="records" size={17}/>Cuestionario</button>
      <button type="button" className="km-button" aria-pressed={tab === 'datos'} onClick={() => setTab('datos')}><Icon name="bee" size={17}/>Visita e inventario</button>
      <button type="button" className="km-button" aria-pressed={tab === 'monitoreo'} onClick={() => setTab('monitoreo')}>Monitoreo</button>
      <button type="button" className="km-button" aria-pressed={tab === 'fotografias'} onClick={() => setTab('fotografias')}>Fotografías{detalle.evidencias?.data ? ' (' + detalle.evidencias.data.items.length + ')' : ''}</button>
    </nav>
    {!detalle.completa && detalle.evidencias && <p className="vt-notice" role="status">Falta comprobar parte del monitoreo o de las fotografías. Consulta el apartado correspondiente y actualiza antes de resolver la revisión.</p>}
    {tab === 'monitoreo' ? <section className="ft-section" aria-label="Monitoreo de esta visita">
      <div className="ft-section-heading"><h4>Monitoreo de esta visita</h4><p>Condiciones y acciones registradas durante la visita de campo.</p></div>
      {detalle.monitoreo?.error ? <div className="vt-error" role="alert"><p>{detalle.monitoreo.error}</p><button type="button" className="km-button" disabled={ocupado} onClick={actualizar}>Volver a consultar monitoreo</button></div>
        : detalle.monitoreo?.data ? <><dl className="vt-monitor-grid">{CAMPOS_MONITOREO.map(([campo, label]) => <div key={campo}><dt>{label}</dt><dd>{detalle.monitoreo.data[campo]?.trim() || 'Sin información registrada'}</dd></div>)}</dl>
          <p className="vt-note">Última actualización: {formatoDatoFicha(detalle.monitoreo.data.actualizadoEn, 'fecha_actualizacion')}</p></>
          : <p className="vt-notice">Aún no se ha registrado un monitoreo para esta visita.</p>}
    </section> : tab === 'fotografias' ? <section className="ft-section" aria-label="Fotografías de esta visita">
      <div className="ft-section-heading"><h4>Evidencias fotográficas</h4><p>Fotografías tomadas para documentar esta visita técnica.</p></div>
      <GaleriaEvidencias lectura={detalle.evidencias} actualizar={actualizar} ocupado={ocupado}/>
    </section> : <section className="ft-section" aria-label={tab === 'respuestas' ? 'Respuestas del trabajador' : 'Datos de la visita e inventario'}>
      <div className="ft-section-heading"><h4>{tab === 'respuestas' ? 'Respuestas del trabajador' : 'Datos verificados en campo'}</h4>
        <p>{tab === 'respuestas' ? 'Consulta todas las opciones elegidas y las especificaciones de «Otro».' : 'Información e inventario registrados durante esta visita.'}</p></div>
      <Dato valor={tab === 'respuestas' ? respuestas : ficha}/>
    </section>}
  </section>;
}

