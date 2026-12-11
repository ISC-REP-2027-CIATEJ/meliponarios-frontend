import { useEffect, useMemo, useRef, useState } from 'react';
import { abrirRegistroPropio } from '../../features/ownerMeliponarios/privateMap';
import { ofertasPublicas } from '../../features/publicMeliponarios/publicBrowseFilters.mjs';
import Icon from '../Explore/Icon';
import { dentroDelArea } from '../Explore/exploreResults.mjs';
import MapCanvas from './MapCanvas';
import { OwnMapNotice } from './OwnMapLayer';
import { useOwnMapRecords } from './useOwnMapRecords';

export default function ExploreMap({ area, puntos, onViewportChange, onOpenDetail, user, sessionReady, ampliado, onAmpliar, mapaRef, cargando, error }) {
  const mapa = useRef(null);
  const ampliar = useRef(null);
  const solicitud = useRef(0);
  const [ocultarPropios, setOcultarPropios] = useState(false);
  const [ubicacion, setUbicacion] = useState(null);
  const [localizando, setLocalizando] = useState(false);
  const [aviso, setAviso] = useState('');
  const propios = useOwnMapRecords(user, sessionReady);
  const puntosPropios = useMemo(() => ocultarPropios ? [] :
    propios.puntos.filter(item => dentroDelArea(item.coordenadas, area)), [propios.puntos, ocultarPropios, area]);

  useEffect(() => () => { solicitud.current++; }, []);

  function seleccionar(punto) {
    const rutaPropia = abrirRegistroPropio(punto);
    if (rutaPropia) window.location.hash = rutaPropia;
    else if (onOpenDetail) onOpenDetail(punto.id);
    else window.location.hash = 'meliponario/' + encodeURIComponent(punto.id);
  }

  function localizar() {
    if (localizando) return;
    if (!navigator.geolocation || !window.isSecureContext) {
      setAviso('Tu navegador no permite obtener la ubicación aquí.');
      return;
    }
    setLocalizando(true);
    setAviso('Solicitando tu ubicación…');
    const token = ++solicitud.current;
    navigator.geolocation.getCurrentPosition(position => {
      if (solicitud.current !== token) return;
      const valor = { coordenadas: [position.coords.latitude, position.coords.longitude], precision: position.coords.accuracy };
      setUbicacion(valor);
      setLocalizando(false);
      setAviso('El mapa muestra tu ubicación aproximada.');
      mapa.current?.localizar(valor.coordenadas);
    }, error => {
      if (solicitud.current !== token) return;
      setLocalizando(false);
      setAviso(error.code === 1 ? 'No se autorizó la ubicación.' : 'No se pudo obtener tu ubicación. Puedes intentarlo de nuevo.');
    }, { timeout: 10000, maximumAge: 60000, enableHighAccuracy: false });
  }

  function quitarUbicacion() {
    solicitud.current++;
    setUbicacion(null);
    setLocalizando(false);
    setAviso('Ubicación retirada.');
  }

  return <section id="explore-map" ref={mapaRef} tabIndex={-1} className="km-explore-map" aria-labelledby="explore-map-title"
    onKeyDown={event => {
      if (event.key === 'Escape' && ampliado && !event.defaultPrevented && !event.currentTarget.querySelector('.leaflet-popup')) {
        onAmpliar();
        ampliar.current?.focus({ preventScroll: true });
      }
    }}>
    <div className="km-heading-row km-explore-map-heading">
      <h2 id="explore-map-title" className="km-section-title">Mapa de meliponarios</h2>
      <button type="button" ref={ampliar} className="km-button km-button--soft" aria-expanded={ampliado} aria-controls="explore-map-canvas"
        onClick={onAmpliar}>{ampliado ? 'Reducir mapa' : 'Ampliar mapa'}</button>
    </div>
    <div className="km-explore-map-actions" role="group" aria-label="Controles del mapa">
      <button type="button" className="km-button" onClick={() => mapa.current?.peninsula()}><Icon name="map" size={17}/>Ver península</button>
      <button type="button" className="km-button" disabled={localizando} onClick={localizar}><Icon name="locate" size={17}/>Cerca de mí</button>
      {ubicacion && <button type="button" className="km-button km-button--quiet" onClick={quitarUbicacion}>Quitar mi ubicación</button>}
    </div>
    <div className="km-explore-map-total">
      {error ? <p role="alert">{error}</p> : <p role="status">{cargando || !area ? 'Cargando meliponarios aprobados…' :
        puntos.length ? puntos.length.toLocaleString('es-MX') + ' en el área' : 'No hay coincidencias en el área'}</p>}
    </div>
    {aviso && <p className="km-explore-map-message" role="status">{aviso}</p>}
    <div id="explore-map-canvas" className="km-explore-map-canvas">
      <MapCanvas ref={mapa} puntos={puntos} puntosPropios={puntosPropios} onSelect={seleccionar} ubicacion={ubicacion}
        onViewportChange={onViewportChange}/>
    </div>
    <div className="km-map-legend" aria-label="Leyenda del mapa">
      {ofertasPublicas.map(({ value, label }) => <span key={value} data-tone={value}>{label}</span>)}
      {propios.visible && <span data-tone="propio">Registros propios</span>}
    </div>
    {propios.visible && <details className="km-explore-map-layers">
      <summary>Capas privadas</summary>
      <label><input type="checkbox" checked={!ocultarPropios} onChange={event => setOcultarPropios(!event.target.checked)}/> Mostrar mis registros</label>
      <OwnMapNotice state={propios}/>
    </details>}
  </section>;
}
