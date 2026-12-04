import test from 'node:test';
import assert from 'node:assert/strict';
import { crearApiCercanos, distanciaLegible, RADIOS_CERCANOS } from '../src/features/publicMeliponarios/cercanosApi.mjs';
import { crearConsultaCercanos, solicitarUbicacion } from '../src/features/publicMeliponarios/consultaCercanos.mjs';
import { crearEntornoLocal, meliponarioCercanoLocal } from './fixtures/especiesCercanos.mjs';

const punto = { latitud: 20.97543, longitud: -89.61234 };
function entorno() { const e = crearEntornoLocal(); return { ...e, api: crearApiCercanos(e.cliente) }; }
const posponer = () => { let resolve, reject; const promise = new Promise((r, j) => { resolve = r; reject = j; }); return { promise, resolve, reject }; };
const vacio = { items: [], hayMas: false, siguienteOffset: 4 };
async function microtareas() { await Promise.resolve(); await Promise.resolve(); }

test('cercanos utiliza el RPC confirmado con radio inicial de 25 km y paginación de cuatro resultados', async () => {
  const e = entorno(), primera = await e.api.buscar(punto), segunda = await e.api.buscar({ ...punto, offset: primera.siguienteOffset });
  assert.equal(primera.items.length, 4); assert(primera.hayMas); assert.equal(segunda.items.length, 4); assert(!segunda.hayMas);
  assert(segunda.items.every(row => !primera.items.some(previa => previa.id === row.id)));
  assert.deepEqual(e.llamadas[0].args, { p_latitud: punto.latitud, p_longitud: punto.longitud, p_radio_km: 25, p_limite: 5, p_offset: 0 });
});
test('todos los radios admitidos corresponden al backend y los valores fuera de contrato no se envían', async () => {
  const e = entorno();
  for (const radio of RADIOS_CERCANOS) await e.api.buscar({ ...punto, radio });
  const previas = e.llamadas.length;
  for (const ajustes of [{ radio: 20 }, { radio: '25' }, { latitud: NaN }, { longitud: Infinity }, { latitud: 91 }, { longitud: -181 }, { offset: -1 }, { offset: 10001 }, { offset: 1.5 }]) {
    await assert.rejects(e.api.buscar({ ...punto, ...ajustes }));
  }
  assert.equal(e.llamadas.length, previas);
});
test('el resultado público selecciona solo campos autorizados y conserva la distancia', async () => {
  const e = entorno(); e.estado.cercanos = [{ ...meliponarioCercanoLocal(), observacion_privada: 'NO PUBLICAR', responsable_principal_id: 'PRIVADO' }];
  const { items } = await e.api.buscar(punto);
  assert.equal(items[0].distanciaKm, 1); assert.equal(items[0].fuente, 'publico-aprobado');
  assert(!JSON.stringify(items).includes('NO PUBLICAR')); assert(!Object.hasOwn(items[0], 'responsable_principal_id'));
});
test('se rechazan registros fuera de operación, sin verificar, distancias inválidas y filas repetidas', async () => {
  for (const cambios of [{ estado_operativo: 'fuera_de_operacion' }, { informacion_tecnica_verificada: false }, { distancia_km: -1 }, { distancia_km: 26 }, { distancia_km: NaN }]) {
    const e = entorno(); e.estado.cercanos = [{ ...meliponarioCercanoLocal(), ...cambios }];
    e.estado.resolver = n => n === 'listar_meliponarios_cercanos' ? { data: e.estado.cercanos, error: null } : undefined;
    await assert.rejects(e.api.buscar(punto));
  }
  const e = entorno(); e.estado.cercanos = [meliponarioCercanoLocal(), meliponarioCercanoLocal()];
  await assert.rejects(e.api.buscar(punto));
});
test('un fallo de consulta no se disfraza como búsqueda vacía ni devuelve datos de demostración', async () => {
  const e = entorno(); e.estado.resolver = n => n === 'listar_meliponarios_cercanos' ? { error: { code: 'PGRST202' } } : undefined;
  await assert.rejects(e.api.buscar(punto), /todavía no está disponible/);
  e.estado.resolver = null; e.estado.cercanos = [];
  assert.deepEqual(await e.api.buscar(punto), vacio);
});
test('iniciar el panel no solicita ubicación ni consulta el servidor hasta una acción de la persona', async () => {
  let solicitudes = 0, consultas = 0;
  const c = crearConsultaCercanos({ pedirUbicacion: async () => { solicitudes++; return punto; }, consultar: async () => { consultas++; return vacio; } });
  c.activar(); assert.equal(solicitudes, 0); assert.equal(consultas, 0);
  await c.localizar(); assert.equal(solicitudes, 1); assert.equal(consultas, 1); assert.equal(c.getSnapshot().fase, 'listo');
  assert(!JSON.stringify(c.getSnapshot()).includes(String(punto.latitud))); c.disponer();
});
test('ubicación denegada conserva la exploración disponible y no ejecuta una búsqueda', async () => {
  let solicitudes = 0;
  const c = crearConsultaCercanos({ pedirUbicacion: () => solicitarUbicacion({ getCurrentPosition(ok, fallo) { fallo({ code: 1 }); } }, true),
    consultar: async () => { solicitudes++; return vacio; } });
  c.activar(); await c.localizar();
  assert.match(c.getSnapshot().error, /No se autorizó/); assert.equal(solicitudes, 0); c.disponer();
});
test('HTTPS, navegador sin geolocalización y errores de tiempo se informan sin coordenadas inventadas', async () => {
  await assert.rejects(solicitarUbicacion({}, true), /no ofrece ubicación/);
  await assert.rejects(solicitarUbicacion({}, false), /HTTPS/);
  for (const code of [2, 3]) await assert.rejects(solicitarUbicacion({ getCurrentPosition(ok, fallo) { fallo({ code }); } }, true));
  let opciones;
  assert.deepEqual(await solicitarUbicacion({ getCurrentPosition(ok, fallo, options) { opciones = options; ok({ coords: { latitude: punto.latitud, longitude: punto.longitud } }); } }, true), punto);
  assert.deepEqual(opciones, { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 });
});
test('cambiar el radio consulta otra vez con la posición en memoria sin pedir permiso de nuevo', async () => {
  const entradas = []; let permisos = 0;
  const c = crearConsultaCercanos({ pedirUbicacion: async () => { permisos++; return punto; }, consultar: async value => { entradas.push(value); return vacio; } });
  c.activar(); await c.localizar(); await c.cambiarRadio(50);
  assert.equal(permisos, 1); assert.equal(entradas[1].radio, 50); assert.equal(entradas[1].latitud, punto.latitud); c.disponer();
});
test('una respuesta del radio anterior se descarta aunque llegue después de la nueva búsqueda', async () => {
  const llamadas = [];
  const c = crearConsultaCercanos({ pedirUbicacion: async () => punto, consultar(entrada, { signal }) { const d = posponer(); llamadas.push({ ...d, entrada, signal }); return d.promise; } });
  c.activar(); const primera = c.localizar(); await microtareas();
  const segunda = c.cambiarRadio(100); assert(llamadas[0].signal.aborted);
  llamadas[1].resolve(vacio); await segunda;
  llamadas[0].resolve({ items: [{ id: 'resultado-obsoleto' }], hayMas: false, siguienteOffset: 4 }); await primera;
  assert.equal(c.getSnapshot().radio, 100); assert.deepEqual(c.getSnapshot().items, []); c.disponer();
});
test('descartar una ubicación pendiente evita la consulta cuando el navegador responde tarde', async () => {
  const d = posponer(); let consultas = 0;
  const c = crearConsultaCercanos({ pedirUbicacion: () => d.promise, consultar: async () => { consultas++; return vacio; } });
  c.activar(); const pendiente = c.localizar(); c.descartar(); d.resolve(punto); await pendiente;
  assert.equal(c.getSnapshot().fase, 'inicio'); assert.equal(consultas, 0); c.disponer();
});
test('descartar la posición impide reutilizarla al cambiar radio y permite volver a solicitarla', async () => {
  let solicitudes = 0, consultas = 0;
  const c = crearConsultaCercanos({ pedirUbicacion: async () => { solicitudes++; return punto; }, consultar: async () => { consultas++; return vacio; } });
  c.activar(); await c.localizar(); c.descartar(); await c.cambiarRadio(10);
  assert.equal(consultas, 1); assert.equal(c.getSnapshot().ubicacionActiva, false);
  await c.localizar(); assert.equal(solicitudes, 2); c.disponer();
});
test('cargar más conserva el orden y detecta resultados repetidos entre páginas sin duplicarlos', async () => {
  let llamada = 0; const first = { id: 'a' };
  const c = crearConsultaCercanos({ pedirUbicacion: async () => punto, consultar: async () => ++llamada === 1
    ? { items: [first], hayMas: true, siguienteOffset: 4 } : { items: [first], hayMas: false, siguienteOffset: 8 } });
  c.activar(); await c.localizar(); await c.cargarMas();
  assert.deepEqual(c.getSnapshot().items, [first]); assert.match(c.getSnapshot().error, /resultados cambiaron/); c.disponer();
});
test('desmontar el panel cancela la búsqueda y no entrega la respuesta al volver a montarlo', async () => {
  const d = posponer(); let signal;
  const c = crearConsultaCercanos({ pedirUbicacion: async () => punto, consultar: (p, options) => { signal = options.signal; return d.promise; } });
  c.activar(); const pendiente = c.localizar(); await microtareas(); c.disponer(); c.activar();
  d.resolve(vacio); await pendiente; assert(signal.aborted); assert.equal(c.getSnapshot().fase, 'inicio'); c.disponer();
});
test('las distancias pequeñas no se muestran como cero kilómetros', () => {
  assert.match(distanciaLegible(0.03), /100 m/); assert.match(distanciaLegible(12.34), /12.3 km/);
});
