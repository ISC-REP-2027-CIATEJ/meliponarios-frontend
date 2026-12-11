import { useEffect, useRef, useState } from 'react';
import Icon from '../Explore/Icon';
import DetailIcon from './DetailIcon';
import useSpeciesAudio from './useSpeciesAudio';

function FotoAmpliada({ abeja, cerrar }) {
  const dialogo = useRef(null);
  useEffect(() => {
    const elemento = dialogo.current;
    elemento.showModal();
    return () => { if (elemento.open) elemento.close(); };
  }, []);
  return <dialog ref={dialogo} className="km-dialog detail-species-zoom" aria-labelledby="detail-species-zoom-title"
    onCancel={event => { event.preventDefault(); cerrar(); }}
    onClick={event => { if (event.target === dialogo.current) cerrar(); }}>
    <div className="km-dialog-heading">
      <div><h2 id="detail-species-zoom-title" className="km-section-title">{abeja.nombre}</h2>
        {abeja.cientifico && abeja.cientifico !== abeja.nombre && <p className="detail-species-zoom-sci"><i>{abeja.cientifico}</i></p>}</div>
      <button type="button" className="km-button km-button--icon" aria-label="Cerrar fotografía" autoFocus onClick={cerrar}><Icon name="close"/></button>
    </div>
    <img src={abeja.imagen} alt={'Fotografía de la abeja ' + abeja.nombre}/>
  </dialog>;
}

function Conteo({ icono, tono, etiqueta, valor }) {
  return <div data-tono={tono}>
    <span className="detail-count-icon"><DetailIcon name={icono} size={22}/></span>
    <dt>{etiqueta}</dt><dd>{valor === null ? 'Sin dato' : valor}</dd>
  </div>;
}

export default function EspeciesPublicas({ abejas }) {
  const sonido = useSpeciesAudio();
  const [ampliada, ampliar] = useState(null);
  const origen = useRef(null);
  function cerrar() {
    ampliar(null);
    requestAnimationFrame(() => origen.current?.focus());
  }
  return <>
    <ul className="detail-species-list" role="list">{abejas.map((a, i) => {
      const clave = (a.cientifico || a.nombre) + i;
      const reproduciendo = sonido.activo === clave, cargando = sonido.cargando === clave;
      return <li className="detail-species-card" key={clave}>
        <div className="detail-species-main">
          {a.imagen ? <button type="button" className="detail-species-photo" aria-label={'Ampliar fotografía de ' + a.nombre}
            onClick={event => { origen.current = event.currentTarget; ampliar(a); }}>
            <img src={a.imagen} alt="" loading="lazy"/>
            <span className="detail-species-expand" aria-hidden="true"><DetailIcon name="expand" size={13}/></span>
          </button> : <span className="detail-species-photo detail-species-photo--empty" aria-hidden="true"><Icon name="bee" size={30}/></span>}
          <div className="detail-species-text">
            <h3>{a.nombre}</h3>
            {a.cientifico && a.cientifico !== a.nombre && <p><i>{a.cientifico}</i></p>}
            {a.audio && <button type="button" className="detail-audio-button" aria-pressed={reproduciendo}
              aria-label={(reproduciendo || cargando ? 'Detener la pronunciación de ' : 'Escuchar la pronunciación de ') + a.nombre}
              onClick={() => sonido.reproducir(clave, a.audio)}>
              <span className="detail-audio-icon" data-activo={reproduciendo || undefined}><DetailIcon name={reproduciendo ? 'stop' : 'sound'} size={17}/></span>
              <span>{cargando ? 'Cargando…' : reproduciendo ? 'Detener' : 'Escuchar pronunciación'}</span>
              {reproduciendo && <span className="detail-audio-wave" aria-hidden="true"><i/><i/><i/></span>}
            </button>}
          </div>
        </div>
        <dl className="detail-species-counts">
          <Conteo icono="colmena" tono="caja" etiqueta="Cajas tecnificadas" valor={a.cajas}/>
          <Conteo icono="jobon" tono="jobon" etiqueta="Jobones" valor={a.jobones}/>
        </dl>
      </li>;
    })}</ul>
    {sonido.error && <p role="alert" className="detail-species-audio-error">{sonido.error}</p>}
    {ampliada && <FotoAmpliada abeja={ampliada} cerrar={cerrar}/>}
  </>;
}
