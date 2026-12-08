export const ADMIN_MANUAL_ROUTE = 'administracion/manual-usuario';
export const MANUAL_ARCHIVO = 'manual-usuario-kaabmap.pdf';

export async function manualPublicado(url, signal, consultar = fetch) {
  try {
    const respuesta = await consultar(url, {
      signal, cache: 'no-store', redirect: 'error', headers: { Range: 'bytes=0-4' },
    });
    if (!respuesta.ok || !respuesta.body ||
        respuesta.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/pdf') {
      await respuesta.body?.cancel();
      return false;
    }
    const lector = respuesta.body.getReader();
    const firma = [37, 80, 68, 70, 45]; // %PDF-
    let indice = 0;
    try {
      for (;;) {
        const { done, value } = await lector.read();
        if (done) return false;
        for (const byte of value) {
          if (byte !== firma[indice++]) return false;
          if (indice === firma.length) return true;
        }
      }
    } finally {
      await lector.cancel();
    }
  } catch {
    return false;
  }
}
