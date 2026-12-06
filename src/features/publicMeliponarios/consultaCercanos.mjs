import { RADIOS_CERCANOS, RADIO_CERCANOS_INICIAL, validarPunto } from './cercanosApi.mjs';

export function solicitarUbicacion(geolocalizacion = globalThis.navigator?.geolocation, contextoSeguro = globalThis.isSecureContext) {
  if (contextoSeguro === false) return Promise.reject(new Error('Abre el sitio mediante HTTPS para usar tu ubicación.'));
  if (!geolocalizacion?.getCurrentPosition) return Promise.reject(new Error('Este navegador no ofrece ubicación. Puedes explorar los meliponarios en el mapa.'));
  return new Promise((resolve, reject) => {
    geolocalizacion.getCurrentPosition(
      position => { try { resolve(validarPunto({ latitud: position.coords.latitude, longitud: position.coords.longitude })); } catch (error) { reject(error); } },
      error => reject(new Error(error.code === 1
        ? 'No se autorizó la ubicación. Puedes permitirla en tu navegador o seguir explorando el mapa.'
        : error.code === 3 ? 'La ubicación tardó demasiado. Vuelve a intentarlo.'
          : 'No se pudo obtener tu ubicación. Comprueba que la ubicación del dispositivo esté disponible.')),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
  });
}

const inicial = radio => Object.freeze({ fase: 'inicio', radio, items: [], hayMas: false, siguienteOffset: 0, ubicacionActiva: false, error: '' });

// La posición de búsqueda vive solo en este cierre; no se escribe en URLs, almacenamiento o perfiles.
export function crearConsultaCercanos({ consultar, pedirUbicacion = solicitarUbicacion }) {
  let estado = inicial(RADIO_CERCANOS_INICIAL), posicion = null, secuencia = 0, abort = null, activa = false;
  const oyentes = new Set();
  const publicar = value => { if (activa) { estado = Object.freeze(value); for (const fn of oyentes) fn(); } };
  function cancelar() { secuencia += 1; abort?.abort(); abort = null; return secuencia; }
  const vigente = numero => activa && numero === secuencia;

  async function buscar(punto, radio, agregar = false) {
    const numero = cancelar(), previos = agregar ? estado.items : [], offset = agregar ? estado.siguienteOffset : 0;
    abort = new AbortController();
    publicar({ ...inicial(radio), items: previos, fase: agregar ? 'cargandoMas' : 'buscando', ubicacionActiva: true });
    try {
      const data = await consultar({ ...punto, radio, offset }, { signal: abort.signal });
      if (!vigente(numero)) return;
      const ids = new Set(previos.map(row => row.id));
      if (!Array.isArray(data?.items) || data.items.some(row => ids.has(row.id))) {
        throw new Error('Los resultados cambiaron durante la consulta. Actualiza la búsqueda.');
      }
      publicar({ ...data, radio, items: [...previos, ...data.items], fase: 'listo', ubicacionActiva: true, error: '' });
    } catch (error) {
      if (!vigente(numero)) return;
      publicar({ ...estado, fase: agregar ? 'listo' : 'error', hayMas: agregar, siguienteOffset: offset, error: error.message });
    }
  }
  return {
    getSnapshot: () => estado,
    subscribe(fn) { oyentes.add(fn); return () => oyentes.delete(fn); },
    activar() { activa = true; },
    disponer() { activa = false; cancelar(); posicion = null; estado = inicial(estado.radio); },
    descartar() { cancelar(); posicion = null; publicar(inicial(estado.radio)); },
    async localizar() {
      if (!activa || ['localizando', 'buscando', 'cargandoMas'].includes(estado.fase)) return;
      const numero = cancelar(), radio = estado.radio; posicion = null;
      publicar({ ...inicial(radio), fase: 'localizando' });
      try {
        const punto = validarPunto(await pedirUbicacion());
        if (!vigente(numero)) return;
        posicion = punto; await buscar(posicion, radio);
      } catch (error) {
        if (vigente(numero)) publicar({ ...inicial(radio), fase: 'error', error: error.message });
      }
    },
    cambiarRadio(radio) {
      if (!RADIOS_CERCANOS.includes(radio) || !activa || radio === estado.radio) return;
      if (posicion) return buscar(posicion, radio);
      cancelar(); publicar(inicial(radio));
    },
    cargarMas() {
      if (activa && posicion && estado.fase === 'listo' && estado.hayMas) return buscar(posicion, estado.radio, true);
    },
  };
}
