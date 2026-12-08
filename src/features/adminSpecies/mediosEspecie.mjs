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

// Algunos sistemas entregan el archivo sin tipo o con un alias. Se normaliza a
// los tipos admitidos por el bucket; cualquier otro formato se rechaza.
const alias = { 'audio/mp3': 'audio/mpeg', 'audio/x-mpeg': 'audio/mpeg', 'image/jpg': 'image/jpeg' };
const tipoPorExtension = {
  imagen: { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' },
  audio: { mp3: 'audio/mpeg', ogg: 'audio/ogg', oga: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4' },
};

export function tipoArchivoEspecie(tipo, archivo) {
  const config = mediosEspecie[tipo];
  if (!config || typeof Blob === 'undefined' || !(archivo instanceof Blob)) return null;
  let mime = alias[archivo.type] || archivo.type;
  if (!Object.hasOwn(config.formatos, mime)) {
    const extension = typeof archivo.name === 'string' ? archivo.name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] : null;
    mime = !archivo.type && extension ? tipoPorExtension[tipo][extension] : null;
  }
  return mime && Object.hasOwn(config.formatos, mime) ? { mime, extension: config.formatos[mime] } : null;
}

export function errorArchivoEspecie(tipo, archivo) {
  const config = mediosEspecie[tipo];
  if (!tipoArchivoEspecie(tipo, archivo)) return 'Formato no admitido. ' + config.ayuda;
  if (!archivo.size) return 'El archivo está vacío. ' + config.ayuda;
  if (archivo.size > config.maxMiB * 1024 ** 2) return 'El archivo supera ' + config.maxMiB + ' MiB. ' + config.ayuda;
  return '';
}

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
