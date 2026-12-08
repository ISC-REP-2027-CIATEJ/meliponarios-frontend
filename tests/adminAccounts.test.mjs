import test from 'node:test';
import assert from 'node:assert/strict';
import { createAdminAccountsApi } from '../src/features/adminUsers/adminAccountsApi.mjs';
import { datosAltaAdmin, enlaceCuentaAdmin, nuevaCuentaAdmin } from '../src/features/adminUsers/adminAccountModel.mjs';
import { qrLocal } from '../src/features/auth/mfaModel.mjs';

const id = '00000000-0000-4000-8000-000000000001';
const alta = () => ({ ...nuevaCuentaAdmin(), nombre: ' Cuenta ', apellidos: ' Prueba ', email: ' DEMO@KAABMAP.TEST ', roleId: '1', emailVerified: true, consentConfirmed: true });
const opciones = { authOrigin: 'https://qa.invalid', appOrigin: 'https://kaabmap.test' };
const link = 'https://qa.invalid/auth/v1/verify?token=solo-demostracion&type=recovery&redirect_to=https%3A%2F%2Fkaabmap.test%2Freset-password';
function entorno(respuesta) {
  const llamadas = [];
  const cliente = { functions: { async invoke(name, args) { llamadas.push({ name, ...args }); return typeof respuesta === 'function' ? respuesta() : respuesta; } } };
  return { llamadas, api: createAdminAccountsApi(cliente, opciones) };
}

test('el alta administrativa usa el contrato de confirmaciones y versiones, sin contraseña', async () => {
  const e = entorno({ data: { ok: true, user: { id }, setupLink: link }, error: null });
  const resultado = await e.api.create({ ...alta(), password: 'no-enviar', confirmEmail: true });
  assert.equal(resultado.setupLink, link);
  assert.equal(e.llamadas.length, 1);
  assert.deepEqual(e.llamadas[0], { name: 'admin-accounts', body: { action: 'create', nombre: 'Cuenta', apellidos: 'Prueba', telefono: null,
    email: 'demo@kaabmap.test', roleId: 1, active: true, emailVerified: true, consentConfirmed: true, termsVersion: 'pruebas-v1', privacyVersion: 'pruebas-v1' } });
});

for (const [campo, valor, patron] of [['emailVerified', false, /correo/], ['consentConfirmed', false, /constancia/],
  ['termsVersion', '', /versión de términos/], ['privacyVersion', 'x'.repeat(41), /versión del aviso/]]) {
  test('no invoca altas sin el dato obligatorio: ' + campo, async () => {
    const e = entorno();
    await assert.rejects(e.api.create({ ...alta(), [campo]: valor }), patron);
    assert.equal(e.llamadas.length, 0);
  });
}

test('las confirmaciones deben ser booleanos, no texto ni valores implícitos', () => {
  assert.throws(() => datosAltaAdmin({ ...alta(), emailVerified: 'true' }), /correo/);
  assert.throws(() => datosAltaAdmin({ ...alta(), consentConfirmed: 'true' }), /constancia/);
});

test('reset_password genera enlace sin enviar una contraseña ni pedir correo automático', async () => {
  const e = entorno({ data: { ok: true, resetLink: link }, error: null });
  assert.equal((await e.api.resetPassword(id)).resetLink, link);
  assert.deepEqual(e.llamadas, [{ name: 'admin-accounts', body: { action: 'reset_password', userId: id } }]);
  assert.equal(e.api.changePassword, undefined);
});

test('el cambio de correo requiere la confirmación institucional explícita', async () => {
  const e = entorno({ data: { ok: true }, error: null });
  assert.throws(() => e.api.changeEmail(id, 'nuevo@kaabmap.test', { emailVerified: false }), /correo/);
  assert.equal(e.llamadas.length, 0);
  await e.api.changeEmail(id, ' NUEVO@KAABMAP.TEST ', { emailVerified: true });
  assert.deepEqual(e.llamadas[0].body, { action: 'email', userId: id, email: 'nuevo@kaabmap.test', emailVerified: true });
});

test('un resultado parcial conserva el bloqueo sin reintentar automáticamente el alta', async () => {
  const e = entorno({ data: null, error: { context: { async json() { return { ok: false, error: { code: 'CREATE_RESULT_UNCERTAIN', partial: true, userId: id, message: 'Revisa la cuenta.' } }; } } } });
  await assert.rejects(e.api.create(alta()), error => error.partial && error.userId === id);
  assert.equal(e.llamadas.length, 1);
});

test('una pérdida de respuesta es incierta y no repite solicitudes', async () => {
  const e = entorno(() => { throw new Error('Error de transporte'); });
  await assert.rejects(e.api.resetPassword(id), error => error.partial === true);
  assert.equal(e.llamadas.length, 1);
});

for (const [status, code, mensaje, partial] of [
  [401, 'AUTH_REQUIRED', /sesión administrativa/, false],
  [403, 'ADMIN_ACCESS_DENIED', /denegó el acceso/, false],
  [404, 'ADMIN_FUNCTION_UNAVAILABLE', /No se encontró/, false],
  [503, 'ADMIN_FUNCTION_UNAVAILABLE', /fallo de servicio/, true],
]) {
  test(`diferencia HTTP ${status} de un fallo de origen y conserva el resultado incierto`, async () => {
    const e = entorno({ data: null, error: { context: { status, async json() { return { message: 'Gateway' }; } } } });
    await assert.rejects(e.api.resetPassword(id), error => error.code === code && mensaje.test(error.message) && error.partial === partial);
    assert.equal(e.llamadas.length, 1);
  });
}

test('una versión antigua del endpoint se presenta como incompatibilidad, sin intentar password', async () => {
  const e = entorno({ data: { ok: false, error: { code: 'UNKNOWN_ACTION', message: 'Operación no disponible.' } }, error: null });
  await assert.rejects(e.api.resetPassword(id), /versión con backend/);
  assert.equal(e.llamadas.length, 1);
  assert.equal(e.llamadas[0].body.action, 'reset_password');
});

test('un alta procesada sin enlace válido queda pendiente de revisión, sin crear otra cuenta', async () => {
  const e = entorno({ data: { ok: true, user: { id }, setupLink: 'https://otro.test/recuperar' }, error: null });
  await assert.rejects(e.api.create(alta()), error => error.partial === true && error.userId === id);
  assert.equal(e.llamadas.length, 1);
});

test('los enlaces se validan por origen y ruta sin abrirlos ni canjearlos', () => {
  assert.equal(enlaceCuentaAdmin(link, opciones), link);
  assert.equal(enlaceCuentaAdmin('https://kaabmap.test/reset-password?token_hash=demo&type=recovery', opciones), 'https://kaabmap.test/reset-password?token_hash=demo&type=recovery');
  for (const value of ['javascript:alert(1)', 'https://externo.test/reset-password?token_hash=demo', 'https://qa.invalid/otra-ruta', 'https://usuario:clave@qa.invalid/auth/v1/verify', 'http://qa.invalid/auth/v1/verify']) {
    assert.throws(() => enlaceCuentaAdmin(value, opciones));
  }
});

test('el QR conserva referencias locales SVG use y elimina el prólogo y DOCTYPE', () => {
  const svg = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="240" height="240"><defs><rect id="pixel" width="8" height="8" fill="#000"/></defs><use xlink:href="#pixel" x="24" y="24"/></svg>';
  const data = qrLocal('data:image/svg+xml;utf-8,' + svg);
  assert(data.startsWith('data:image/svg+xml;charset=utf-8,'));
  const normalizado = decodeURIComponent(data.split(',')[1]);
  assert.match(normalizado, /<use xlink:href="#pixel"/);
  assert(!normalizado.includes('DOCTYPE'));
  assert.match(normalizado, /fill="#000"/);
});

test('el QR admite SVG crudo, percent-encoded, utf8, base64 y prefijo repetido', () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><rect width="20" height="20"/></svg>';
  const esperado = qrLocal(svg);
  for (const value of ['data:image/svg+xml;utf8,' + svg, 'data:image/svg+xml,' + encodeURIComponent(svg),
    'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64'), 'data:image/svg+xml;utf-8,data:image/svg+xml;utf-8,' + svg]) assert.equal(qrLocal(value), esperado);
});

test('el QR rechaza recursos externos, eventos, entidades y URL de esquemas ajenos', () => {
  for (const svg of ['<svg><use href="https://externo.test/pixel"/></svg>', '<svg><path style="fill:url(https://externo.test/pixel)"/></svg>',
    '<!DOCTYPE svg [<!ENTITY secret SYSTEM "file:///prueba">]><svg>&secret;</svg>', '<svg onclick="alert(1)"></svg>', '<svg><script/></svg>']) assert.equal(qrLocal(svg), '');
});
