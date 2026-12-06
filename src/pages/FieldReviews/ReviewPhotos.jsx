import { useEffect, useId, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { leerFotosRevision } from '../../features/fieldReviews/fotosRevision.mjs';

const mensajes = {
  permiso: 'Tu cuenta ya no tiene permiso para ver estas fotografías.',
  conexion: 'No se pudo cargar la fotografía. Comprueba tu conexión e inténtalo de nuevo.',
  vencida: 'El enlace de la fotografía venció. Vuelve a cargar la galería.',
  ausente: 'El archivo de esta fotografía no está disponible.',
  archivo: 'El archivo no se pudo mostrar como imagen.',
  contrato: 'La galería de revisión no está disponible en este momento.',
};

export default function ReviewPhotos({ record, user }) {
  const id = useId();
  const habilitada = Number(user.roleId) === 4 && record.estado === 'en_revision' && record.trabajadorRevisorId === user.id;
  return <section aria-labelledby={id} className="km-record-inset mt-7 p-4">
    <h3 id={id} className="font-bold">Fotografías</h3>
    {habilitada ? <Galeria key={user.id + ':' + record.id} record={record}/>
      : <p className="mt-2 text-sm text-muted">Las fotografías privadas están disponibles para el trabajador que tiene a cargo la revisión en curso.</p>}
  </section>;
}

function Galeria({ record }) {
  const [resultado, guardar] = useState(null);
  const [intento, reintentar] = useState(0);
  const [vista, ver] = useState(null);
  const [fallidas, marcar] = useState([]);
  useEffect(() => {
    const control = new AbortController();
    const urls = [];
    async function cargar() {
      try {
        const datos = await leerFotosRevision(supabase, record, { signal: control.signal });
        if (control.signal.aborted) return;
        const fotos = datos.fotos.map(({ blob, ...foto }) => {
          if (!blob) return foto;
          const url = URL.createObjectURL(blob);
          urls.push(url);
          return { ...foto, url };
        });
        guardar({ ...datos, fotos });
      } catch {
        if (!control.signal.aborted) guardar({ estado: 'conexion', fotos: [] });
      }
    }
    void cargar();
    return () => { control.abort(); urls.forEach(url => URL.revokeObjectURL(url)); };
  }, [record, intento]);
  if (!resultado) return <p role="status" className="mt-2">Cargando fotografías…</p>;
  const incompleta = resultado.estado !== 'lista' || resultado.fotos.some(foto => !foto.url) || fallidas.length > 0;
  return <div className="mt-3 grid gap-3">
    {resultado.estado !== 'lista' && <p role="alert">{mensajes[resultado.estado]}</p>}
    {resultado.estado === 'lista' && !resultado.fotos.length && <p>No hay fotografías en este registro.</p>}
    {!!resultado.fotos.length && <ul className="km-review-gallery">{resultado.fotos.map(foto => <li key={foto.id}>
      {foto.url && !fallidas.includes(foto.id)
        ? <button type="button" className="km-button" aria-label={'Ampliar fotografía ' + foto.posicion} onClick={() => ver(foto)}>
          <img src={foto.url} alt={foto.descripcion || 'Fotografía ' + foto.posicion} loading="lazy"
            onError={() => marcar(anterior => [...anterior, foto.id])}/>
        </button> : <p>{'Fotografía ' + foto.posicion + ' · ' + mensajes[foto.estado || 'archivo']}</p>}
      {foto.descripcion && <p className="whitespace-pre-wrap">{foto.descripcion}</p>}
    </li>)}</ul>}
    {incompleta && <button type="button" className="km-button justify-self-start" onClick={() => { guardar(null); marcar([]); reintentar(n => n + 1); }}>Volver a cargar fotografías</button>}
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
