import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { leerFotosRevision } from '../../features/fieldReviews/fotosRevision.mjs';

export function useReviewPhotos(record, habilitada) {
  const [lectura, guardar] = useState(null);
  const [intento, reintentar] = useState(0);
  useEffect(() => {
    if (!habilitada) return;
    const control = new AbortController();
    const urls = [];
    async function cargar() {
      try {
        const datos = await leerFotosRevision(supabase, record, { signal: control.signal });
        if (control.signal.aborted) return;
        const fotos = await Promise.all(datos.fotos.map(async ({ blob, ...foto }) => {
          if (!blob) return foto;
          const url = URL.createObjectURL(blob);
          urls.push(url);
          const imagen = new Image();
          imagen.src = url;
          try { await imagen.decode(); return { ...foto, url }; }
          catch { return { ...foto, estado: 'archivo' }; }
        }));
        if (!control.signal.aborted) guardar({ record, intento, datos: { ...datos, fotos } });
      } catch {
        if (!control.signal.aborted) guardar({ record, intento, datos: { estado: 'conexion', fotos: [] } });
      }
    }
    void cargar();
    return () => { control.abort(); urls.forEach(url => URL.revokeObjectURL(url)); };
  }, [record, habilitada, intento]);
  return {
    resultado: habilitada && lectura?.record === record && lectura.intento === intento ? lectura.datos : null,
    recargar: () => reintentar(n => n + 1),
  };
}
