import { BUCKET_FOTOS, normalizarFotosPropias, sinObjeto, TIPOS_FOTO, urlSegura } from '../ownerMeliponarios/supabasePhotos.mjs';

export function estadoArchivo(error) {
  const status = Number(error?.statusCode || error?.status);
  const detalle = String(error?.message || '');
  if (/expired|vencid|expirad/i.test(detalle)) return 'vencida';
  if (sinObjeto(error)) return 'ausente';
  if ([401, 403].includes(status) || error?.code === '42501') return 'permiso';
  return 'conexion';
}

export async function leerFotosRevision(client, solicitud, { signal, fetchImage = fetch } = {}) {
  const { data, error } = await client.rpc('obtener_solicitud_basica_territorial', { p_solicitud_id: solicitud.id });
  if (error) {
    const estado = ['PGRST202', '42883'].includes(error.code) ? 'contrato' : estadoArchivo(error);
    return { estado, fotos: [] };
  }
  if (data?.solicitud?.id !== solicitud.id || data?.solicitud?.estado !== 'en_revision' ||
    data?.meliponario?.id !== solicitud.meliponarioId || !Array.isArray(data.imagenes)) {
    return { estado: 'contrato', fotos: [] };
  }
  let fotos;
  try { fotos = normalizarFotosPropias(data.imagenes, solicitud.meliponarioId); }
  catch { return { estado: 'contrato', fotos: [] }; }
  const bucket = client.storage.from(BUCKET_FOTOS);
  const archivos = await Promise.all(fotos.map(async ({ ruta, ...foto }) => {
    try {
      signal?.throwIfAborted();
      const { data: firma, error: fallo } = await bucket.createSignedUrl(ruta, 60);
      if (fallo) return { ...foto, estado: estadoArchivo(fallo) };
      const url = urlSegura(firma?.signedUrl, client.supabaseUrl);
      if (!url || decodeURIComponent(new URL(url).pathname) !== '/storage/v1/object/sign/' + BUCKET_FOTOS + '/' + ruta) {
        return { ...foto, estado: 'contrato' };
      }
      const respuesta = await fetchImage(url, { signal, cache: 'no-store', referrerPolicy: 'no-referrer', redirect: 'error' });
      if (!respuesta.ok) {
        const detalle = await respuesta.json().catch(() => ({}));
        return { ...foto, estado: estadoArchivo({ ...detalle, status: respuesta.status }) };
      }
      const blob = await respuesta.blob();
      return TIPOS_FOTO.includes(blob.type) && blob.size > 0 ? { ...foto, blob } : { ...foto, estado: 'archivo' };
    } catch { return { ...foto, estado: 'conexion' }; }
  }));
  return { estado: 'lista', fotos: archivos };
}
