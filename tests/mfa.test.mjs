import test from 'node:test';
import assert from 'node:assert/strict';
import { codigoTotpValido, errorMfa, qrLocal, validarEstadoMfa } from '../src/features/auth/mfaModel.mjs';
import { crearMfaApi } from '../src/features/auth/mfaApi.mjs';
import { crearSesionSegura } from '../src/features/auth/secureSession.mjs';
import { observarSesion } from '../src/features/auth/sessionObserver.mjs';
import { clienteMfa, factorTotp, DEMO_SECRET } from './fixtures/mfaClient.mjs';
import { setTimeout as pausa } from 'node:timers/promises';

function entorno(options) {
  const mock = clienteMfa(options);
  const mfa = crearMfaApi(mock.client, null);
  return { ...mock, mfa, sesion: crearSesionSegura(mock.client, mfa) };
}

test('administración sin factor se detiene antes de perfiles tanto al entrar como al restaurar', async () => {
  const e = entorno();
  assert.equal((await e.sesion.login(' DEMO@KAABMAP.TEST ', 'demo')).mfaRequired, true);
  assert.equal((await e.sesion.getSession()).mfaRequired, true);
  assert.equal(e.count('profile'), 0);
  assert.equal(e.count('enroll'), 0);
  assert.deepEqual(e.state.llamadas.find(([n]) => n === 'login')[1], { email: 'demo@kaabmap.test', password: 'demo' });
});

for (const role of [2, 3, 4, 5]) test(`rol ${role} sin factor entra después del RPC MFA`, async () => {
  const e = entorno({ role });
  const user = await e.sesion.getSession();
  assert.equal(user.mfaRequired, false);
  assert.equal(user.roleId, role);
  assert(e.state.llamadas.findIndex(([n]) => n === 'kaabmap_mfa_estado') < e.state.llamadas.findIndex(([n]) => n === 'profile'));
});

for (const role of [1, 2, 3, 4, 5]) test(`rol ${role} con factor verificado en AAL1 requiere código`, async () => {
  const e = entorno({ role, factores: [factorTotp()] });
  assert.equal((await e.sesion.getSession()).mfaRequired, true);
  assert.equal(e.count('profile'), 0);
  const actual = await e.mfa.consultar('cuenta-1');
  assert.equal(actual.fase, 'codigo');
  assert.equal(e.count('enroll'), 0);
});

test('AAL2 con perfil activo habilita acceso sin pedir otro código', async () => {
  const e = entorno({ aal: 'aal2', factores: [factorTotp()] });
  const user = await e.sesion.getSession();
  assert.equal(user.mfaRequired, false);
  assert.equal(user.name, 'Cuenta Prueba');
  assert.equal((await e.mfa.consultar(user.id)).fase, 'activa');
  assert.equal(e.count('challenge'), 0);
});

test('administración sin factor incluso con AAL2 no evita el alta obligatoria', async () => {
  const e = entorno({ aal: 'aal2' });
  assert.equal((await e.sesion.getSession()).mfaRequired, true);
  assert.equal(e.count('profile'), 0);
});

test('sin sesión no se solicita perfil ni MFA', async () => {
  const e = entorno({ signedIn: false });
  assert.equal(await e.sesion.getSession(), null);
  assert.equal(e.count('kaabmap_mfa_estado'), 0);
  assert.equal(e.count('profile'), 0);
});

for (const override of [null, {}, { rolId: 1 }, { rolId: 1, obligatorio: false, factorVerificado: false, aal: 'aal1', requiereVerificacion: false }]) {
  test('estado ausente o incoherente bloquea sin consultar perfiles: ' + JSON.stringify(override), async () => {
    const e = entorno();
    e.client.rpc = async () => ({ data: override, error: null });
    await assert.rejects(e.sesion.getSession(), /seguridad/);
    assert.equal(e.count('profile'), 0);
  });
}

test('error del RPC no cierra sesión ni lo interpreta como usuario público', async () => {
  const e = entorno({ statusError: { code: '42501', message: 'detalle privado' } });
  await assert.rejects(e.sesion.getSession(), /seguridad/);
  assert.equal(e.count('logout'), 0);
  assert.equal(e.count('profile'), 0);
});

test('perfil inactivo o con rol distinto nunca se autoriza', async () => {
  for (const profile of [{ rol_id: 1, activo: false }, { rol_id: 2, activo: true }]) {
    const e = entorno({ aal: 'aal2', factores: [factorTotp()], profile });
    await assert.rejects(e.sesion.getSession(), profile.activo ? /perfil activo/ : { code: 'ACCOUNT_INACTIVE' });
  }
});

test('un cambio de cuenta al leer el perfil descarta los datos anteriores', async () => {
  const e = entorno({ role: 5 });
  e.state.onProfile = () => { e.state.actor = 'cuenta-otra'; };
  await assert.rejects(e.sesion.getSession(), /sesión cambió/);
});

test('vincular requiere una acción explícita y dos pulsaciones comparten una sola alta', async () => {
  const e = entorno();
  await e.mfa.consultar('cuenta-1');
  assert.equal(e.count('enroll'), 0);
  const a = e.mfa.iniciar('cuenta-1');
  const b = e.mfa.iniciar('cuenta-1');
  assert.equal(a, b);
  const result = await a;
  assert.equal(result.fase, 'vinculando');
  assert.equal(result.secreto, DEMO_SECRET);
  assert(result.qr.includes('%23'));
  assert.equal(e.count('enroll'), 1);
  assert.equal((await e.mfa.iniciar('cuenta-1')).fase, 'pendiente');
  assert.equal(e.count('enroll'), 1);
});

test('autenticador verificado existente se reutiliza sin generar QR', async () => {
  const e = entorno({ factores: [factorTotp()] });
  assert.equal((await e.mfa.iniciar('cuenta-1')).fase, 'codigo');
  assert.equal(e.count('enroll'), 0);
});

test('recargar una vinculación devuelve estado pendiente sin volver a exponer su secreto', async () => {
  const e = entorno();
  await e.mfa.iniciar('cuenta-1');
  const nuevaInstancia = crearMfaApi(e.client, null);
  const result = await nuevaInstancia.consultar('cuenta-1');
  assert.equal(result.fase, 'pendiente');
  assert(!JSON.stringify(result).includes(DEMO_SECRET));
  assert(!Object.hasOwn(result, 'qr'));
});

test('si enroll se guardó pero devolvió error, consulta factores y no repite el alta', async () => {
  const e = entorno({ enrollError: { code: 'mfa_factor_name_conflict' } });
  assert.equal((await e.mfa.iniciar('cuenta-1')).fase, 'pendiente');
  assert.equal(e.count('enroll'), 1);
});

test('Web Locks coordina dos instancias y evita duplicados entre pestañas', async () => {
  const e = entorno();
  let cola = Promise.resolve();
  const names = [];
  const locks = { request(name, fn) { names.push(name); const job = cola.then(fn); cola = job.catch(() => {}); return job; } };
  const a = crearMfaApi(e.client, locks), b = crearMfaApi(e.client, locks);
  const result = await Promise.all([a.iniciar('cuenta-1'), b.iniciar('cuenta-1')]);
  assert.equal(e.count('enroll'), 1);
  assert.deepEqual(result.map(r => r.fase), ['vinculando', 'pendiente']);
  assert.equal(new Set(names).size, 1);
});

test('reiniciar borra solo el factor pendiente elegido y después crea un nuevo QR', async () => {
  const e = entorno({ factores: [factorTotp('unverified'), factorTotp('unverified', 'otro')] });
  const result = await e.mfa.reiniciar('cuenta-1', 'totp-1');
  // Se conserva otro pendiente: no se crean ni borran factores ajenos a la selección.
  assert.equal(result.fase, 'pendiente');
  assert.deepEqual(e.state.llamadas.filter(([n]) => n === 'unenroll').map(([,id]) => id), ['totp-1']);
  assert.equal(e.count('enroll'), 0);
  const solo = entorno({ factores: [factorTotp('unverified')] });
  assert.equal((await solo.mfa.reiniciar('cuenta-1', 'totp-1')).fase, 'vinculando');
  assert.equal(solo.count('unenroll'), 1);
  assert.equal(solo.count('enroll'), 1);
});

test('reiniciar nunca elimina un factor ya verificado', async () => {
  const e = entorno({ factores: [factorTotp()] });
  assert.equal((await e.mfa.reiniciar('cuenta-1', 'totp-1')).fase, 'codigo');
  assert.equal(e.count('unenroll'), 0);
  assert.equal(e.count('enroll'), 0);
});

test('un error de eliminación confirmado no se compensa creando otro factor', async () => {
  const e = entorno({ factores: [factorTotp('unverified')], unenrollError: { status: 500 } });
  await assert.rejects(e.mfa.reiniciar('cuenta-1', 'totp-1'), /reinicio/);
  assert.equal(e.count('enroll'), 0);
});

test('código de seis dígitos conserva ceros iniciales y no admite números ni símbolos', async () => {
  for (const code of ['', '12345', '1234567', '12 345', '１２３４５６', 123456]) assert.equal(codigoTotpValido(code), false);
  assert.equal(codigoTotpValido('000123'), true);
  const e = entorno({ factores: [factorTotp()] });
  await assert.rejects(e.mfa.verificar('cuenta-1', 'totp-1', '123'), /seis dígitos/);
  assert.equal(e.count('challenge'), 0);
  await e.mfa.verificar('cuenta-1', 'totp-1', '000123');
  assert.equal(e.state.llamadas.find(([n]) => n === 'verify')[1].code, '000123');
});

test('verificar renueva sesión y confirma MFA antes de autorizar perfil', async () => {
  const e = entorno({ factores: [factorTotp('unverified')] });
  await e.mfa.verificar('cuenta-1', 'totp-1', '012345');
  assert.equal((await e.sesion.getSession()).mfaRequired, false);
  const names = e.state.llamadas.map(([n]) => n);
  assert(names.indexOf('verify') < names.indexOf('refresh'));
  assert(names.indexOf('refresh') < names.indexOf('profile'));
  assert(names.slice(names.indexOf('refresh') + 1, names.indexOf('profile')).includes('kaabmap_mfa_estado'));
});

test('código vencido o incorrecto permite reintentar sin enrolar ni autorizar', async () => {
  const e = entorno({ factores: [factorTotp()], verifyError: { code: 'mfa_verification_failed', message: DEMO_SECRET } });
  await assert.rejects(e.mfa.verificar('cuenta-1', 'totp-1', '123456'), /código no es válido/);
  assert.equal(e.mfa.verificando(), false);
  assert.equal(e.count('profile'), 0);
  assert.equal(e.count('enroll'), 0);
  e.state.verifyError = null;
  assert.equal((await e.mfa.verificar('cuenta-1', 'totp-1', '123456')).fase, 'activa');
});

test('el límite de intentos se presenta sin filtrar respuestas del proveedor', async () => {
  const e = entorno({ factores: [factorTotp()], challengeError: { status: 429, message: DEMO_SECRET } });
  await assert.rejects(e.mfa.verificar('cuenta-1', 'totp-1', '123456'), /Espera un momento/);
  assert(!errorMfa({ message: DEMO_SECRET }).includes(DEMO_SECRET));
});

test('fallo al renovar no se presenta como activación confirmada', async () => {
  const e = entorno({ factores: [factorTotp()], refreshError: { code: 'network_error' } });
  await assert.rejects(e.mfa.verificar('cuenta-1', 'totp-1', '123456'), /No pudimos confirmar/);
  assert.equal(e.count('profile'), 0);
});

test('una cuenta cambiada antes de la acción no recibe altas ni retos', async () => {
  const e = entorno({ actor: 'cuenta-otra', factores: [factorTotp()] });
  await assert.rejects(e.mfa.iniciar('cuenta-1'), /sesión cambió/);
  await assert.rejects(e.mfa.verificar('cuenta-1', 'totp-1', '123456'), /sesión cambió/);
  assert.equal(e.count('enroll'), 0);
  assert.equal(e.count('challenge'), 0);
});

test('un factor de otro tipo no se sustituye para saltar la verificación existente', async () => {
  const e = entorno({ factores: [{ id: 'phone', factor_type: 'phone', status: 'verified' }] });
  assert.equal((await e.mfa.iniciar('cuenta-1')).fase, 'otro_metodo');
  assert.equal(e.count('enroll'), 0);
  assert.equal((await e.sesion.getSession()).mfaRequired, true);
});

test('solo se aceptan QR SVG de datos locales y se codifica el color con #', () => {
  assert(qrLocal('data:image/svg+xml;utf-8,<svg><path fill="#000"/></svg>').includes('%23'));
  for (const value of ['https://externo.test/qr', 'data:text/html,<script/>', 'data:image/svg+xml;utf-8,<svg><script/></svg>',
    'data:image/svg+xml;utf-8,<svg onload="alert(1)"/>', 'data:image/svg+xml;utf-8,<svg><image href="https://externo.test"/></svg>']) assert.equal(qrLocal(value), '');
});

test('estado con AAL discordante no puede desbloquear acceso', () => {
  assert.throws(() => validarEstadoMfa({ rolId: 1, obligatorio: true, factorVerificado: true, aal: 'aal2', requiereVerificacion: false },
    { currentLevel: 'aal1', nextLevel: 'aal2' }));
});

test('cerrar sesión afecta a este navegador y conserva el factor verificado', async () => {
  const e = entorno({ factores: [factorTotp()] });
  await e.sesion.logout();
  assert.deepEqual(e.state.llamadas.find(([n]) => n === 'logout')[1], { scope: 'local' });
  assert.equal(e.state.factores[0].status, 'verified');
  assert.equal(await e.sesion.getSession(), null);
});

test('el observador consulta fuera del callback de Auth y descarta respuestas anteriores', async () => {
  const e = entorno();
  let dentro = false, lecturas = 0;
  let resolver;
  const cambios = [];
  const obs = observarSesion(e.client.auth, async () => {
    assert.equal(dentro, false); lecturas++;
    if (lecturas === 1) return new Promise(resolve => { resolver = resolve; });
    return { id: 'cuenta-otra' };
  }, { onUser: user => cambios.push(user), onError: assert.fail, onChecking() {} });
  const anterior = obs.actualizar();
  dentro = true; e.emit('SIGNED_IN'); dentro = false;
  await pausa(15);
  resolver({ id: 'cuenta-1' }); await anterior;
  assert.deepEqual(cambios, [{ id: 'cuenta-otra' }]);
  obs.dispose();
});

test('signed out y desmontar invalidan lecturas en curso', async () => {
  const e = entorno();
  let resolver;
  const cambios = [];
  const obs = observarSesion(e.client.auth, () => new Promise(resolve => { resolver = resolve; }),
    { onUser: user => cambios.push(user), onError: assert.fail, onChecking() {} });
  const lectura = obs.actualizar();
  e.emit('SIGNED_OUT'); resolver({ id: 'cuenta-1' }); await lectura;
  assert.deepEqual(cambios, [null]);
  obs.dispose();
  e.emit('SIGNED_IN'); await pausa(10);
  assert.deepEqual(cambios, [null]);
});

test('renovar el token de la misma cuenta no desmonta módulos ni pierde borradores', async () => {
  const e = entorno();
  let bloqueos = 0;
  const obs = observarSesion(e.client.auth, async () => ({ id: 'cuenta-1' }),
    { onUser() {}, onError: assert.fail, onChecking() { bloqueos++; } });
  obs.aceptar({ id: 'cuenta-1' });
  e.emit('TOKEN_REFRESHED'); await pausa(10);
  assert.equal(bloqueos, 0);
  obs.dispose();
});
