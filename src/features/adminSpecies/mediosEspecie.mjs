export const BUCKET_ESPECIES = 'kaabmap-especies';
export const mediosEspecie = {
  imagen: {
    formatos: { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' },
    extension: /\.(?:jpe?g|png|webp)$/,
    maxMiB: 5,
    ayuda: 'JPEG, PNG o WebP de hasta 5 MiB.',
  },
  audio: {
    formatos: {
      'audio/mpeg': 'mp3', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/x-wav': 'wav',
      'audio/wave': 'wav', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/m4a': 'm4a',
    },
    extension: /\.(?:mp3|ogg|oga|wav|m4a)$/,
    maxMiB: 10,
    ayuda: 'MP3, OGG, WAV o M4A de hasta 10 MiB.',
  },
};

export function rutaMedioEspecie(id, tipo, ruta) {
  if (typeof ruta !== 'string' || !/^[a-f0-9-]{36}$/i.test(id)) return null;
  const prefijo = 'especies/' + id + '/';
  const nombre = ruta.slice(prefijo.length);
  return ruta.startsWith(prefijo) && /^[A-Za-z0-9_-]+\.[a-z0-9]+$/.test(nombre) &&
    mediosEspecie[tipo].extension.test(nombre) ? ruta : null;
}

export function urlMedioEspecie(cliente, id, tipo, ruta) {
  const segura = rutaMedioEspecie(id, tipo, ruta);
  return segura ? cliente.storage.from(BUCKET_ESPECIES).getPublicUrl(segura).data.publicUrl : null;
}
