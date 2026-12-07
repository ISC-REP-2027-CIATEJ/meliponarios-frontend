import { useEffect, useId, useRef, useState } from 'react';

const mensajes = {
  permiso: 'Tu cuenta ya no tiene permiso para ver estas fotografías.',
  conexion: 'No se pudo cargar la fotografía. Comprueba tu conexión e inténtalo de nuevo.',
  vencida: 'El enlace de la fotografía venció. Vuelve a cargar la galería.',
  ausente: 'El archivo de esta fotografía no está disponible.',
  archivo: 'El archivo no se pudo mostrar como imagen.',
  contrato: 'La galería de revisión no está disponible en este momento.',
};

export default function ReviewPhotos({ habilitada, resultado, recargar }) {
  const id = useId();
  return <section aria-labelledby={id} className="km-record-inset mt-7 p-4">
    <h3 id={id} className="font-bold">Fotografías</h3>
    {habilitada ? <Galeria resultado={resultado} recargar={recargar}/>
      : <p className="mt-2 text-sm text-muted">Las fotografías privadas están disponibles para el trabajador que tiene a cargo la revisión en curso.</p>}
  </section>;
}

function Galeria({ resultado, recargar }) {
  const [vista, ver] = useState(null);
  if (!resultado) return <p role="status" className="mt-2">Cargando fotografías…</p>;
  const incompleta = resultado.estado !== 'lista' || resultado.fotos.some(foto => !foto.url);
  return <div className="mt-3 grid gap-3">
    {resultado.estado !== 'lista' && <p role="alert">{mensajes[resultado.estado]}</p>}
    {resultado.estado === 'lista' && !resultado.fotos.length && <p>No hay fotografías en este registro.</p>}
    {!!resultado.fotos.length && <ul className="km-review-gallery">{resultado.fotos.map(foto => <li key={foto.id}>
      {foto.url
        ? <button type="button" className="km-button" aria-label={'Ampliar fotografía ' + foto.posicion} onClick={() => ver(foto)}>
          <img src={foto.url} alt={foto.descripcion || 'Fotografía ' + foto.posicion} loading="lazy"/>
        </button> : <p>{'Fotografía ' + foto.posicion + ' · ' + mensajes[foto.estado || 'archivo']}</p>}
      {foto.descripcion && <p className="whitespace-pre-wrap">{foto.descripcion}</p>}
    </li>)}</ul>}
    {incompleta && <button type="button" className="km-button justify-self-start" onClick={recargar}>Volver a cargar fotografías</button>}
    {vista && <Ampliacion foto={vista} cerrar={() => ver(null)}/>}
  </div>;
}

function Ampliacion({ foto, cerrar }) {
  const dialogo = useRef(null);
  const id = useId();
  useEffect(() => { dialogo.current.showModal(); }, []);
  return <dialog ref={dialogo} className="km-dialog km-dialog--photo" aria-labelledby={id} onClose={cerrar}>
    <div className="km-dialog-heading"><h2 id={id}>Fotografía {foto.posicion}</h2>
      <button type="button" autoFocus className="km-button" onClick={() => dialogo.current.close()}>Cerrar fotografía</button>
    </div>
    <img className="max-h-[68svh] w-full object-contain" src={foto.url} alt={foto.descripcion || 'Fotografía del meliponario'}/>
    {foto.descripcion && <p className="mt-3 whitespace-pre-wrap break-words">{foto.descripcion}</p>}
  </dialog>;
}
