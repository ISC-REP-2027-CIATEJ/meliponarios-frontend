import { useId, useRef, useState } from 'react';
import Icon from '../../pages/Explore/Icon';
import { usePublicPhotos } from './usePublicMeliponarios';

export default function PublicGallery({ id, nombre }) {
  const { fotos, faltantes, loading, error, recargar } = usePublicPhotos(id);
  const [elegida, setElegida] = useState(null);
  const [fallidas, setFallidas] = useState([]);
  const dialogo = useRef(null);
  const titulo = useId();
  const disponibles = fotos.filter(foto => !fallidas.includes(foto.url));
  const actual = disponibles.find(foto => foto.id === elegida) || disponibles[0];
  const indice = disponibles.indexOf(actual);
  const descripcion = actual?.descripcion || 'Fotografía de ' + nombre;
  function fallo(foto) {
    if (disponibles.length === 1 && actual?.id === foto.id) dialogo.current?.close();
    setFallidas(previas => previas.includes(foto.url) ? previas : [...previas, foto.url]);
  }
  return <section aria-label="Fotografías del meliponario" className="km-panel overflow-hidden">
    {actual ? <button type="button" className="block w-full border-0 bg-soft p-0"
      aria-label="Ampliar fotografía pública" onClick={event => {
        event.currentTarget.focus({ preventScroll: true });
        dialogo.current.showModal();
      }}><img src={actual.url} alt={descripcion} className="block aspect-[16/9] w-full object-cover" referrerPolicy="no-referrer" onError={() => fallo(actual)}/></button> :
      <div className="flex aspect-[16/9] flex-col items-center justify-center gap-3 bg-soft p-5 text-center text-muted"><span className="km-icon-tile"><Icon name="bee" size={30}/></span><p role="status">{loading ? 'Cargando fotografías…' : error ? 'No pudimos cargar las fotografías.' : 'Sin fotografías públicas disponibles.'}</p></div>}
    <div className="p-5">
      {disponibles.length > 1 && <div className="mb-4 flex flex-wrap gap-3" aria-label="Elegir fotografía">{disponibles.map((foto, index) => <button type="button" key={foto.id} onClick={() => setElegida(foto.id)} aria-pressed={foto.id === actual?.id} aria-label={'Ver fotografía ' + (index + 1)} className={'overflow-hidden rounded-xl border-2 border-solid bg-[#edf1e7] p-0 ' + (foto.id === actual?.id ? 'border-[#123f2d]' : 'border-transparent')}><img src={foto.url} alt="" className="h-16 w-24 object-cover" loading="lazy" referrerPolicy="no-referrer" onError={() => fallo(foto)}/></button>)}</div>}
      {actual?.descripcion && <p className="mb-3 text-sm leading-relaxed text-[#65715f]">{actual.descripcion}</p>}
      {error && <p role="alert" className="mb-3 text-sm text-[#842a20]">{error}</p>}
      {(faltantes > 0 || fallidas.some(url => fotos.some(foto => foto.url === url))) && <p className="mb-3 text-sm text-[#65715f]">Algunas fotografías no están disponibles por ahora.</p>}
      <div className="flex flex-wrap items-center justify-between gap-3"><span className="text-xs text-muted">{disponibles.length} {disponibles.length === 1 ? 'fotografía pública' : 'fotografías públicas'}</span><button type="button" disabled={loading} onClick={() => {
        setFallidas([]); recargar();
      }} className="km-button"><Icon name="refresh" size={16}/>Actualizar fotografías</button></div>
    </div>
    <dialog ref={dialogo} className="km-dialog km-dialog--photo" aria-labelledby={titulo}>
      <div className="km-dialog-heading">
        <h2 id={titulo}>Fotografías del meliponario</h2>
        <button type="button" autoFocus className="km-button" onClick={() => dialogo.current.close()}>Cerrar fotografía</button>
      </div>
      {actual && <><img src={actual.url} alt={descripcion} loading="lazy" referrerPolicy="no-referrer"
        className="max-h-[60svh] w-full object-contain" onError={() => fallo(actual)}/>
      <p className="mt-2 break-words text-sm" aria-live="polite">{indice + 1} de {disponibles.length}{actual.descripcion && ' · ' + actual.descripcion}</p>
      {disponibles.length > 1 && <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="km-button" disabled={indice === 0}
          onClick={() => setElegida(disponibles[indice - 1].id)}>Fotografía anterior</button>
        <button type="button" className="km-button" disabled={indice === disponibles.length - 1}
          onClick={() => setElegida(disponibles[indice + 1].id)}>Fotografía siguiente</button>
      </div>}</>}
    </dialog>
  </section>;
}
