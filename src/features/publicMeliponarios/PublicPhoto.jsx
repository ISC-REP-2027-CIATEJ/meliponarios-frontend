import { useEffect, useRef, useState } from 'react';
import Icon from '../../pages/Explore/Icon';
import { usePublicPhotos } from './usePublicMeliponarios';

export default function PublicPhoto({ id, nombre, className = '', compact = false, defer = false, priority = false }) {
  const placeholder = useRef(null);
  const [nearViewport, setNearViewport] = useState(false);
  const canObserve = typeof IntersectionObserver === 'function';
  const waiting = defer && canObserve && !nearViewport;
  const { fotos, loading, error } = usePublicPhotos(waiting ? null : id);
  const [fallidas, setFallidas] = useState([]);

  useEffect(() => {
    if (!waiting || !placeholder.current) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect();
        setNearViewport(true);
      }
    }, { rootMargin: '200px 0px' });
    observer.observe(placeholder.current);
    return () => observer.disconnect();
  }, [waiting]);

  const foto = fotos.find(item => !fallidas.includes(item.url));
  if (foto) return <img src={foto.url} alt={foto.descripcion || 'Fotografía de ' + nombre}
    loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined} decoding="async"
    referrerPolicy="no-referrer" className={'block object-cover ' + className} onError={() => setFallidas(previas => [...previas, foto.url])}/>;
  const mensaje = waiting || loading ? 'Cargando fotografía…' : error || fallidas.length ? 'Fotografía no disponible' : 'Sin fotografías públicas disponibles';
  return <div ref={placeholder} role="img" aria-label={mensaje + ' · ' + nombre} className={'km-public-photo-empty flex flex-col items-center justify-center gap-2 text-center ' + (compact ? 'km-public-photo-empty--compact ' : 'min-h-20 p-4 ') + className}>
    <Icon name={compact ? 'records' : 'bee'} size={compact ? 25 : 34}/>
    {!compact && <span className="text-xs">{mensaje}</span>}
  </div>;
}
