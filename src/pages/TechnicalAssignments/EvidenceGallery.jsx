import { useEffect, useRef, useState } from 'react';
import { formatoDatoFicha } from '../../features/technicalAssignments/technicalSheetPresentation.mjs';

function Fotografia({ foto, ampliar }) {
  const [fallo, fallar] = useState(false);
  return <figure className="vt-photo">
    {!foto.url || fallo ? <div className="vt-photo-missing"><strong>Fotografía {foto.posicion}</strong><p>No se pudo abrir esta imagen. Actualiza las fotografías para volver a comprobarla.</p></div>
      : <button type="button" onClick={ampliar} aria-label={'Ampliar fotografía ' + foto.posicion}>
        <img src={foto.url} alt={'Evidencia de la visita · fotografía ' + foto.posicion} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => fallar(true)}/>
        <span>Ampliar fotografía</span>
      </button>}
    <figcaption><strong>Fotografía {foto.posicion}</strong><span>{formatoDatoFicha(foto.fecha, 'fecha_creacion')}</span></figcaption>
  </figure>;
}

function ImagenAmpliada({ fotos, inicial, cerrar }) {
  const dialogo = useRef(null), [indice, cambiar] = useState(inicial), [fallo, fallar] = useState(false);
  const foto = fotos[indice];
  useEffect(() => {
    const el = dialogo.current; el.showModal();
    return () => { if (el.open) el.close(); };
  }, []);
  function mover(nuevo) { if (nuevo >= 0 && nuevo < fotos.length) { cambiar(nuevo); fallar(false); } }
  return <dialog ref={dialogo} className="km-dialog vt-photo-dialog" aria-labelledby="vt-photo-title"
    onCancel={event => { event.preventDefault(); cerrar(); }}
    onClick={event => { if (event.target === event.currentTarget) cerrar(); }}
    onKeyDown={event => {
      if (event.key === 'ArrowLeft') { event.preventDefault(); mover(indice - 1); }
      if (event.key === 'ArrowRight') { event.preventDefault(); mover(indice + 1); }
    }}>
    <header><h3 id="vt-photo-title">Fotografía {foto.posicion} de la visita</h3><button type="button" className="km-button" onClick={cerrar} autoFocus>Cerrar imagen</button></header>
    {fallo ? <p role="alert">La imagen no está disponible. Cierra y actualiza las fotografías para comprobar su acceso.</p>
      : <img key={foto.url} src={foto.url} alt={'Evidencia ampliada · fotografía ' + foto.posicion} referrerPolicy="no-referrer" onError={() => fallar(true)}/>}
    <footer><button type="button" className="km-button" disabled={indice === 0} onClick={() => mover(indice - 1)}>Anterior</button>
      <span>{indice + 1} de {fotos.length}</span>
      <button type="button" className="km-button" disabled={indice === fotos.length - 1} onClick={() => mover(indice + 1)}>Siguiente</button></footer>
  </dialog>;
}

function GaleriaDisponible({ data, actualizar, ocupado }) {
  const [abierta, abrir] = useState(null);
  const [caducada, caducar] = useState(() => data.venceEn !== null && Date.now() >= data.venceEn);
  useEffect(() => {
    if (data.venceEn === null) return undefined;
    const timer = setTimeout(() => caducar(true), Math.max(0, data.venceEn - Date.now()));
    return () => clearTimeout(timer);
  }, [data.venceEn]);
  const fotos = data.items.filter(f => f.url);
  return <>
    <div className="vt-section-toolbar"><p>{data.items.length ? data.items.length + ' fotografías registradas en esta visita.' : 'Esta visita no tiene fotografías confirmadas.'}</p>
      <button type="button" className="km-button" disabled={ocupado} onClick={actualizar}>Actualizar fotografías</button></div>
    {caducada ? <p className="vt-notice" role="status">El acceso temporal a las imágenes venció. Pulsa Actualizar fotografías para volver a verlas.</p>
      : <><div className="vt-photo-grid">{data.items.map(foto => <Fotografia key={foto.id + ':' + foto.url} foto={foto} ampliar={() => abrir(fotos.findIndex(f => f.id === foto.id))}/>)}</div>
        {abierta !== null && abierta >= 0 && <ImagenAmpliada fotos={fotos} inicial={abierta} cerrar={() => abrir(null)}/>}</>}
  </>;
}

export default function GaleriaEvidencias({ lectura, actualizar, ocupado }) {
  if (lectura?.error) return <div className="vt-error" role="alert"><p>{lectura.error}</p><button type="button" className="km-button" disabled={ocupado} onClick={actualizar}>Volver a consultar fotografías</button></div>;
  if (!lectura?.data) return <p role="status">Las fotografías todavía no se han consultado.</p>;
  return <GaleriaDisponible key={lectura.data.venceEn ?? 'vacia'} data={lectura.data} actualizar={actualizar} ocupado={ocupado}/>;
}
