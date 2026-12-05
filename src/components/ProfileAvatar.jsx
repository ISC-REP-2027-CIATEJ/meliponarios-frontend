import { useEffect, useState } from 'react';
import { perfilApi } from '../features/profile/profileService';

export default function ProfileAvatar({ actor, nombre, ruta, version = 0, habilitado = true,
  className = 'km-account-avatar', api = perfilApi, etiqueta = '' }) {
  const [imagen, mostrar] = useState(null);
  const clave = [actor, ruta, version, habilitado].join(':');
  useEffect(() => {
    if (!habilitado || !actor || !ruta) return;
    const control = new AbortController();
    let local = null;
    Promise.resolve().then(() => api.imagen(actor, ruta, { signal: control.signal }))
      .then(blob => {
        if (control.signal.aborted) return;
        local = URL.createObjectURL(blob);
        mostrar({ clave, url: local });
      }).catch(() => { if (!control.signal.aborted) mostrar({ clave, url: null }); });
    return () => { control.abort(); if (local) URL.revokeObjectURL(local); };
  }, [actor, ruta, version, habilitado, clave, api]);
  const url = imagen?.clave === clave ? imagen.url : null;
  return <span className={className}>
    {url ? <img src={url} alt={etiqueta} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }}
      onError={() => mostrar({ clave, url: null })}/>
      : <span aria-hidden={etiqueta ? undefined : true} aria-label={etiqueta || undefined}>{(nombre?.trim() || 'U').charAt(0).toUpperCase()}</span>}
  </span>;
}
