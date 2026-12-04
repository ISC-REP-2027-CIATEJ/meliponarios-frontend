import { useEffect, useId, useState, useSyncExternalStore } from 'react';
import { obtenerMeliponariosCercanos } from '../../features/publicMeliponarios/publicService';
import { RADIOS_CERCANOS, distanciaLegible } from '../../features/publicMeliponarios/cercanosApi.mjs';
import { crearConsultaCercanos } from '../../features/publicMeliponarios/consultaCercanos.mjs';
import { OfertaTag } from '../../features/publicMeliponarios/PublicBrowseControls';
import EstadoOperativoTag from '../../features/publicMeliponarios/EstadoOperativoTag';
import PublicPhoto from '../../features/publicMeliponarios/PublicPhoto';
import Icon from './Icon';
import './CercanosPanel.css';

export default function CercanosPanel({ abrir, consultar = obtenerMeliponariosCercanos, pedirUbicacion }) {
  const id = useId();
  const [control] = useState(() => crearConsultaCercanos({ consultar, pedirUbicacion }));
  const estado = useSyncExternalStore(control.subscribe, control.getSnapshot, control.getSnapshot);
  useEffect(() => { control.activar(); return () => control.disponer(); }, [control]);
  const ocupado = ['localizando', 'buscando', 'cargandoMas'].includes(estado.fase);
  return <section className="km-nearby" aria-labelledby={id + '-titulo'}>
    <div className="km-heading-row"><h2 id={id + '-titulo'} className="km-section-title">Meliponarios cerca de ti</h2></div>
    <div className="km-panel km-nearby-body">
      <p className="km-nearby-intro">Encuentra meliponarios públicos y verificados alrededor de tu ubicación.</p>
      <div className="km-nearby-controls"><label htmlFor={id + '-radio'}>Radio de búsqueda
        <select id={id + '-radio'} className="km-field" value={estado.radio} disabled={estado.fase === 'localizando'}
          onChange={event => control.cambiarRadio(Number(event.target.value))}>
          {RADIOS_CERCANOS.map(radio => <option key={radio} value={radio}>{radio} km</option>)}</select></label>
        <button type="button" className="km-button km-button--primary" disabled={ocupado} onClick={() => control.localizar()}>
          <Icon name="locate" size={18}/>{estado.ubicacionActiva ? 'Actualizar ubicación' : 'Usar mi ubicación'}</button></div>
      {estado.fase === 'inicio' && <p className="km-nearby-help">Tú decides cuándo compartir la ubicación. Se utiliza para esta consulta y no se guarda en tu perfil.</p>}
      {ocupado && <p role="status" className="km-nearby-help">{estado.fase === 'localizando' ? 'Obteniendo tu ubicación…' : estado.fase === 'cargandoMas' ? 'Buscando más meliponarios…' : 'Consultando meliponarios en un radio de ' + estado.radio + ' km…'}</p>}
      {estado.error && <p role="alert" className="km-status">{estado.error}</p>}
      {estado.fase === 'listo' && !estado.items.length && <div className="km-nearby-empty"><span className="km-icon-tile"><Icon name="pin" size={23}/></span>
        <h3>No hay meliponarios publicados en este radio</h3><p>Prueba un radio mayor o continúa explorando el mapa.</p></div>}
      {!!estado.items.length && <><p className="km-nearby-help" role="status">{estado.items.length} {estado.items.length === 1 ? 'meliponario encontrado' : 'meliponarios encontrados'} · Más cercanos primero</p>
        <div className="km-nearby-list">{estado.items.map(item => <a className="km-nearby-card" key={item.id} href={'#meliponario/' + encodeURIComponent(item.id)}
          onClick={abrir ? event => { if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) { event.preventDefault(); abrir(item); } } : undefined}>
          <div className="km-nearby-photo"><PublicPhoto id={item.id} nombre={item.nombre} className="h-full w-full" compact/></div>
          <div className="km-nearby-info"><strong>{item.nombre}</strong><span>{[item.localidad, item.municipio].filter(Boolean).join(', ')}</span>
            <span className="km-nearby-distance"><Icon name="locate" size={15}/>{distanciaLegible(item.distanciaKm)}</span>
            <span className="km-nearby-tags"><OfertaTag item={item}/><EstadoOperativoTag item={item}/></span></div>
        </a>)}</div>
        <p className="km-nearby-help">Distancias aproximadas en línea recta desde la ubicación consultada.</p></>}
      {estado.hayMas && <button type="button" className="km-button km-nearby-more" disabled={ocupado} onClick={() => control.cargarMas()}>Ver más cercanos</button>}
      {(estado.ubicacionActiva || estado.fase === 'localizando') && <button type="button" className="km-button km-button--quiet km-nearby-forget" onClick={() => control.descartar()}>Dejar de usar mi ubicación</button>}
    </div>
  </section>;
}
