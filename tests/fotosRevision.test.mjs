import test from 'node:test';
import assert from 'node:assert/strict';
import { leerFotosRevision } from '../src/features/fieldReviews/fotosRevision.mjs';

const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const solicitud = { id: id(1), meliponarioId: id(2) };
const ruta = id(2) + '/' + id(3) + '.png';
const foto = { id: id(3), posicion: 1, ruta_storage: ruta, descripcion: '  Observación original  ' };
const origen = 'https://kaabmap.test';
const firma = { signedUrl: origen + '/storage/v1/object/sign/kaabmap-meliponarios/' + ruta + '?token=prueba' };

function entorno({ imagenes = [foto], error = null, firmado = { data: firma }, datos = {} } = {}) {
  const llamadas = [];
  return { llamadas, client: {
    supabaseUrl: origen,
    async rpc(nombre, args) {
      llamadas.push([nombre, args]);
      return { data: { solicitud: { id: id(1), estado: 'en_revision' }, meliponario: { id: id(2) }, imagenes, ...datos }, error };
    },
    storage: { from(bucket) { return { async createSignedUrl(path, seconds) {
      llamadas.push([bucket, path, seconds]);
      return firmado;
    } }; } },
  } };
}

test('consulta el detalle autorizado y descarga solo una firma del mismo objeto privado', async () => {
  const { client, llamadas } = entorno();
  const resultado = await leerFotosRevision(client, solicitud, { fetchImage: async (url, opciones) => {
    assert.equal(url, firma.signedUrl);
    assert.equal(opciones.cache, 'no-store');
    return new Response(new Blob(['foto fabricada'], { type: 'image/png' }));
  } });
  assert.deepEqual(llamadas, [
    ['obtener_solicitud_basica_territorial', { p_solicitud_id: id(1) }], ['kaabmap-meliponarios', ruta, 60],
  ]);
  assert.equal(resultado.fotos[0].descripcion, foto.descripcion);
  assert.equal(resultado.fotos[0].blob.type, 'image/png');
});

test('distingue una galería vacía de un permiso denegado y de un contrato incompleto', async () => {
  for (const [entrada, estado] of [
    [{ imagenes: [] }, 'lista'], [{ error: { code: '42501' } }, 'permiso'],
    [{ datos: { imagenes: undefined } }, 'contrato'], [{ error: { code: 'PGRST202' } }, 'contrato'],
    [{ datos: { meliponario: { id: id(20) } } }, 'contrato'],
  ]) {
    const { client, llamadas } = entorno(entrada);
    assert.deepEqual(await leerFotosRevision(client, solicitud), { estado, fotos: [] });
    assert.equal(llamadas.length, 1);
  }
});

test('separa enlace vencido, archivo ausente, permiso y conexión al descargar', async () => {
  for (const [fetchImage, esperado] of [
    [async () => Response.json({ message: 'JWT expired' }, { status: 400 }), 'vencida'],
    [async () => Response.json({ message: 'Object not found' }, { status: 404 }), 'ausente'],
    [async () => Response.json({}, { status: 403 }), 'permiso'],
    [async () => { throw new TypeError('Offline'); }, 'conexion'],
  ]) {
    const { client } = entorno();
    assert.equal((await leerFotosRevision(client, solicitud, { fetchImage })).fotos[0].estado, esperado);
  }
});

test('no descarga si la firma corresponde a otro origen u objeto', async () => {
  for (const signedUrl of [firma.signedUrl.replace('kaabmap.test', 'otro.test'), firma.signedUrl.replace(id(3), id(4))]) {
    const { client } = entorno({ firmado: { data: { signedUrl } } });
    const fotos = await leerFotosRevision(client, solicitud, { fetchImage: () => assert.fail('Firma ajena') });
    assert.equal(fotos.fotos[0].estado, 'contrato');
  }
});
