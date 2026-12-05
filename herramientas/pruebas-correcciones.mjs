import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as esperar } from 'node:timers/promises';
import { createServer } from 'vite';
import { hoyMexico } from '../src/features/visits/fechasVisita.mjs';
import { actorAuditoria, eventoAuditoria, exportacionAuditoria } from '../tests/fixtures/auditoria.mjs';
import { registroInventario, respuestaSnapshot } from '../tests/fixtures/reportesBackend.mjs';

const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const cuenta = (rol, inactiva = false) => ({
  id: rol === 1 ? actorAuditoria : id(inactiva ? 14 : rol), aud: 'authenticated', role: 'authenticated',
  email: 'cuenta' + rol + '@kaabmap.test', app_metadata: {}, user_metadata: {},
});
const tokenParte = dato => Buffer.from(JSON.stringify(dato)).toString('base64url');
const foto = { id: id(103), posicion: 1, ruta_storage: id(102) + '/' + id(103) + '.png', descripcion: 'Vista de las cajas' };
const solicitud = { id: id(101), meliponario_id: id(102), nombre: 'Meliponario de prueba', estado: 'enviada',
  localidad: 'Popolá', municipio: 'Valladolid', numero_intento: 1, fecha_envio: '2026-12-03T06:00:00Z' };
const hoy = hoyMexico();
const publicos = Array.from({ length: 23 }, (_, i) => ({
  id: id(300 + i), nombre: 'Meliponario público ' + String(i + 1).padStart(2, '0'), descripcion: 'Descripción pública fabricada',
  municipio: 'Valladolid', localidad: 'Popolá', latitud: 20.71 + i * .0001, longitud: -88.19 + i * .0001,
  nombre_contacto: 'Contacto de prueba', telefono_contacto: '9991234567',
  categoria_marcador: 'venta_miel', ofrece_venta_miel: true, ofrece_visitas: false, informacion_tecnica_verificada: true,
}));
const comentario = 'Primera línea del motivo.\n' + 'DetalleLargo'.repeat(32);
const visita = { asignacion_id: id(106), meliponario_id: id(102), nombre_meliponario: solicitud.nombre,
  fecha_programada: hoy, hora_programada: '11:30:00', localidad_nombre: 'Popolá', trabajador_nombre: 'Trabajadora de prueba',
  tipo_visita: 'seguimiento', estado_asignacion: 'asignada', estado_formulario: 'en_revision', motivo_asignacion: comentario };
let fotoModo = 'disponible', tomada = false, programada = false, periodoTerritorial = null;
const url = 'http://127.0.0.1:43175';
const consultas = [];
const png = readFileSync(new URL('../public/images/meliponarios/cajas.png', import.meta.url));

async function servicio(req, res, next) {
  const peticion = new URL(req.url, url);
  if (!/^\/(?:auth|rest|storage)\/v1\//.test(peticion.pathname)) return next();
  const nombre = peticion.pathname.split('/').at(-1);
  const payload = req.headers.authorization?.split('.')[1];
  let claims;
  try { claims = payload ? JSON.parse(Buffer.from(payload, 'base64url')) : {}; } catch { claims = {}; }
  const rol = Number(claims.fixtureRole || 0);
  const perfil = { id: claims.sub, rol_id: rol, activo: !claims.inactiva, nombre: 'Cuenta', apellidos: String(rol) };
  const [codigo, datos] = await (async () => {
    let entrada = {};
    for await (const bloque of req) entrada = Buffer.concat([Buffer.isBuffer(entrada) ? entrada : Buffer.alloc(0), bloque]);
    if (Buffer.isBuffer(entrada)) entrada = JSON.parse(entrada.toString() || '{}');
    consultas.push(nombre);
    if (nombre === 'user') return [200, cuenta(rol, claims.inactiva)];
    if (nombre === 'logout') return [204, null];
    if (nombre === 'kaabmap_mfa_estado') return [200, { rolId: rol, obligatorio: rol === 1, factorVerificado: rol === 1,
      requiereVerificacion: false, aal: rol === 1 ? 'aal2' : 'aal1' }];
    if (nombre === 'perfiles') return [200, req.headers.accept?.includes('object') ? perfil : rol ? [perfil] : []];
    if (nombre === 'km_admin_catalogo_asignaciones') return rol === 1 ? [200, {
      usuarios: [{ id: id(4), nombre: 'Persona', apellidos: 'de campo', rol_id: 4, activo: true }],
      zonas: [{ id: id(109), nombre: 'Oriente', activo: true, localidades: [{ id: id(110), nombre: 'Popolá', municipio: 'Valladolid' }] }],
      asignaciones: periodoTerritorial ? [periodoTerritorial] : [],
    }] : [403, { code: '42501' }];
    if (nombre === 'km_admin_asignar_zona') {
      assert.equal(rol, 1); assert.equal(entrada.p_usuario_id, id(4)); assert.equal(entrada.p_zona_id, id(109));
      periodoTerritorial = { id: entrada.p_asignacion_id, usuario_id: id(4), zona_id: id(109), nombre: 'Persona',
        apellidos: 'de campo', rol_id: 4, zona: 'Oriente', zona_activa: true, vigente: true,
        fecha_inicio: '2026-12-01T06:00:00Z', fecha_fin: null, observaciones: 'Motivo de prueba' };
      return [200, periodoTerritorial.id];
    }
    if (nombre === 'km_admin_finalizar_asignacion') {
      assert.equal(rol, 1); assert.equal(entrada.p_asignacion_id, periodoTerritorial.id);
      periodoTerritorial = { ...periodoTerritorial, vigente: false, fecha_fin: '2026-12-05T06:00:00Z' };
      return [200, periodoTerritorial.id];
    }
    if (nombre === 'km_campo_bandeja') return [200, { rol_id: rol, zonas: [{ nombre: 'Oriente' }], total: 1,
      solicitudes: [{ ...solicitud, estado: tomada ? 'en_revision' : 'enviada' }], contadores: { pendientes: 1, correccion: 0, aprobada: 0, rechazada: 0 } }];
    if (nombre === 'km_campo_ficha') return [200, { ...solicitud, estado: tomada ? 'en_revision' : 'enviada',
      trabajador_revisor_id: tomada ? id(4) : null, abejas: [], revisiones: [], descripcion: comentario }];
    if (nombre === 'tomar_solicitud_territorial') { assert.equal(rol, 4); tomada = true; return [200, solicitud.id]; }
    if (nombre === 'obtener_solicitud_basica_territorial') {
      if (rol !== 4 || !tomada || fotoModo === 'permiso') return [403, { code: '42501' }];
      return [200, { solicitud: { id: solicitud.id, estado: 'en_revision' }, meliponario: { id: solicitud.meliponario_id },
        imagenes: fotoModo === 'vacia' ? [] : [foto] }];
    }
    if (peticion.pathname.startsWith('/storage/v1/object/sign/')) {
      if (req.method === 'POST') return [200, { signedURL: '/object/sign/kaabmap-meliponarios/' + foto.ruta_storage + '?token=prueba' }];
      if (fotoModo === 'vencida') return [400, { message: 'Token expired' }];
      if (fotoModo === 'ausente') return [404, { message: 'Object not found' }];
      if (fotoModo === 'conexion') return [503, { message: 'Simulación sin conexión' }];
      return [200, png];
    }
    const offset = Number(peticion.searchParams.get('offset') || String(req.headers.range || '0').split('-')[0]);
    if (nombre === 'admin_consultar_bitacora') return [200, { eventos: [eventoAuditoria({ ocurrido_en: entrada.p_desde })], siguiente_antes_de_id: null }];
    if (nombre === 'admin_exportar_bitacora') return [200, exportacionAuditoria({ formato: entrada.p_formato, eventos: [eventoAuditoria({ ocurrido_en: entrada.p_desde })] })];
    if (nombre === 'investigador_inventario_territorial_snapshot') return [200, {
      ...respuestaSnapshot([registroInventario(1)], entrada),
      fechaConsulta: new Date().toISOString(), expiraEn: new Date(Date.now() + 1800000).toISOString(),
    }];
    if (nombre === 'trabajador_programar_visita_tecnica') { assert.equal(rol, 4); programada = true; return [200, visita.asignacion_id]; }
    if (offset > 0) return [200, []];
    if (nombre === 'listar_meliponarios_publicos') return [200, entrada.p_id ? publicos.filter(fila => fila.id === entrada.p_id) : publicos];
    if (nombre === 'municipios') return [200, [{ id: id(107), nombre: 'Valladolid' }]];
    if (nombre === 'especies') return [200, [{ id: id(108), nombre_cientifico: 'Melipona beecheii', nombre_comun: 'Xunán kab' }]];
    if (['coord_calendario_visitas_tecnicas', 'mis_visitas_tecnicas_calendario', 'cliente_mis_visitas_tecnicas'].includes(nombre)) return [200, [visita]];
    if (nombre === 'mis_visitas_tecnicas_trabajador_detalle') return [200, [{ ...visita,
      fecha_programada: programada ? hoy : null, hora_programada: null }]];
    if (nombre === 'coord_agenda_visitas_tecnicas') return [200, [{ meliponario_id: id(102), nombre: solicitud.nombre, localidad: 'Popolá' }]];
    if (nombre === 'coord_historial_visitas_tecnicas') return [200, [{ ...visita, fecha_asignacion: '2026-12-01T14:00:00Z' }]];
    if (nombre === 'coord_historial_programacion_visitas') return [200, [
      { ...visita, fecha_cambio: '2026-12-04T14:00:00Z', fecha_anterior: hoy, hora_anterior: '09:00', fecha_nueva: hoy, hora_nueva: '11:30', motivo: comentario },
      { ...visita, fecha_cambio: '2026-12-03T14:00:00Z', fecha_nueva: hoy, hora_nueva: '09:00' },
      { ...visita, fecha_cambio: null, fecha_nueva: hoy },
    ]];
    return [200, []];
  })();
  res.statusCode = codigo;
  res.setHeader('content-type', Buffer.isBuffer(datos) ? 'image/png' : 'application/json');
  if (Array.isArray(datos)) res.setHeader('content-range', datos.length ? '0-' + (datos.length - 1) + '/' + datos.length : '*/0');
  res.end(Buffer.isBuffer(datos) ? datos : JSON.stringify(datos));
}
const mock = { name: 'datos-fabricados-correcciones', configureServer(server) {
  server.middlewares.use((req, res, next) => servicio(req, res, next).catch(error => {
    res.statusCode = 500; res.end(JSON.stringify({ message: error.message }));
  }));
} };
process.env.VITE_SUPABASE_URL = url;
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'clave-local-fabricada-correciones';
const candidatos = [process.env.KAABMAP_CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/chromium', '/usr/bin/google-chrome'].filter(Boolean);
const ejecutable = candidatos.find(existsSync);
assert(ejecutable, 'Define KAABMAP_CHROME con la ruta a Chromium.');
const temporal = mkdtempSync(join(tmpdir(), 'kaabmap-correcciones-'));
const servidor = await createServer({ plugins: [mock], server: { host: '127.0.0.1', port: 43175, strictPort: true } });
await servidor.listen();
const chrome = spawn(ejecutable, ['--headless=new', '--disable-background-networking', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--remote-debugging-port=0', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--user-data-dir=' + temporal, url], { stdio: 'ignore' });
let socket;
const pendientes = new Map();
let secuencia = 0;
async function hasta(accion, nombre) {
  for (let i = 0; i < 120; i++) {
    try { if (await accion()) return; }
    catch (error) { if (!/navigated or closed|destroyed|Cannot find context/i.test(error.message)) throw error; }
    await esperar(65);
  }
  throw Error('No se comprobó: ' + nombre);
}
const cdp = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++secuencia;
  pendientes.set(id, { resolve, reject });
  socket.send(JSON.stringify({ id, method, params }));
});
const evalua = async expresion => {
  const resultado = await cdp('Runtime.evaluate', { expression: expresion, returnByValue: true, awaitPromise: true });
  if (resultado.exceptionDetails) throw Error(resultado.exceptionDetails.exception?.description || expresion);
  return resultado.result?.value;
};
const selector = valor => 'document.querySelector(' + JSON.stringify(valor) + ')';
const texto = valor => evalua('document.body.innerText.includes(' + JSON.stringify(valor) + ')');
const boton = valor => '[...document.querySelectorAll("button")].find(b=>b.getClientRects().length&&b.textContent.trim()===' + JSON.stringify(valor) + ')';
const pulsar = async expr => {
  await hasta(() => evalua('(()=>{const elemento='+expr+'; return Boolean(elemento?.getClientRects().length && !elemento.disabled)})()'), expr);
  await evalua('(()=>{const elemento='+expr+'; elemento?.focus(); elemento?.click()})()');
};
async function captura(nombre) {
  const { data } = await cdp('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(temporal, nombre + '.png'), Buffer.from(data, 'base64'));
}
async function descargas() {
  for (const [formato, etiqueta, firma] of [['pdf','PDF','%PDF'], ['xlsx','Excel','PK']]) {
    const previos = new Set(readdirSync(temporal));
    const localizar = () => readdirSync(temporal).find(nombre=>nombre.endsWith('.'+formato) && !previos.has(nombre));
    await pulsar(boton('Descargar ' + etiqueta));
    await hasta(localizar, 'descarga ' + formato);
    assert.equal(readFileSync(join(temporal, localizar())).subarray(0, firma.length).toString(), firma);
  }
}
const tecla = async key => {
  const code = key === 'Escape' ? 27 : key === 'Tab' ? 9 : 13;
  for (const type of ['keyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code });
};
async function ruta(destino) {
  await evalua('location.hash=' + JSON.stringify(destino));
  await hasta(() => evalua('location.hash==='+JSON.stringify('#'+destino)+'&&Boolean(document.querySelector("main h1"))'), destino);
}
async function seleccionar(campo, valor) {
  const control = selector(campo);
  await hasta(() => evalua('Boolean(' + control + '?.querySelector("option[value=' + "'" + valor + "'" + ']"))'), 'opción ' + campo);
  await evalua('(()=>{const campo='+control+'; campo.value='+JSON.stringify(valor)+'; campo.dispatchEvent(new Event("change",{bubbles:true}));})()');
}
async function entrar(rol, destino, inactiva = false) {
  const storage = 'sb-127-auth-token';
  const usuario = cuenta(rol, inactiva);
  const ahora = Math.floor(Date.now() / 1000);
  const token = [tokenParte({ typ: 'JWT', alg: 'HS256' }), tokenParte({ sub: usuario.id, fixtureRole: rol, inactiva,
    exp: ahora + 3600, aal: rol === 1 ? 'aal2' : 'aal1', role: 'authenticated', aud: 'authenticated' }), 'ZmlybWE'].join('.');
  const sesion = { access_token: token, refresh_token: 'simulada', expires_at: ahora + 3600, token_type: 'bearer', user: usuario };
  await evalua(rol ? 'localStorage.setItem('+JSON.stringify(storage)+','+JSON.stringify(JSON.stringify(sesion))+')' : 'localStorage.clear()');
  const busqueda = '?prueba=' + secuencia;
  await cdp('Page.navigate', { url: url + '/' + busqueda + '#' + destino });
  await hasta(async () => await evalua('location.search==='+JSON.stringify(busqueda)) &&
    (inactiva || !rol ? await texto(inactiva ? 'Cuenta inactiva' : 'Iniciar sesión')
      : await evalua('document.querySelector(".km-account-label")?.textContent===' + JSON.stringify('Cuenta ' + rol))), 'sesión ' + rol);
}
const menu = '[aria-label="Abrir menú"]';
async function abrirMenu() {
  await hasta(() => evalua('(()=>{const boton='+selector(menu)+'; const panel=boton&&document.getElementById(boton.getAttribute("aria-controls")); if (!boton?.getClientRects().length || !panel) return false; if (!panel.open) boton.click(); return panel.open;})()'), 'menú abierto');
  const rectangulo = await evalua('document.querySelector(".km-drawer-panel").getBoundingClientRect().toJSON()');
  assert.equal(rectangulo.x, 0);
  assert.equal(rectangulo.y, 0);
  assert.equal(rectangulo.height, await evalua('innerHeight'));
  assert.equal(await evalua('document.activeElement.getAttribute("aria-label")'), 'Cerrar menú');
}
async function cerrarMenu() {
  await tecla('Escape');
  await hasta(() => evalua('!document.querySelector(".km-drawer[open]") && document.activeElement.matches(".km-menu-toggle")'), 'Escape y retorno de foco');
}
const grupos = {
  0: ['explorar'],
  1: ['explorar','administracion/bajas','administracion/cobertura','territorio/equipos','administracion/asignaciones','administracion/productos','administracion/especies','reportes/administracion','administracion/usuarios','administracion/usuarios/crear','seguridad'],
  2: ['explorar','investigacion','reportes/investigacion','seguridad'],
  3: ['explorar','campo/solicitudes','territorio/equipos','campo/asignaciones-tecnicas','agenda-visitas','reportes/coordinador','seguridad'],
  4: ['explorar','campo/solicitudes','campo/asignaciones-tecnicas','agenda-visitas','reportes/trabajador','seguridad'],
  5: ['explorar','mis-meliponarios','nuevo-meliponario','agenda-visitas','seguridad'],
};

try {
  const puerto = join(temporal, 'DevToolsActivePort');
  await hasta(() => existsSync(puerto), 'Chromium iniciado');
  const devtools = 'http://127.0.0.1:' + readFileSync(puerto, 'utf8').split(/\r?\n/)[0];
  const [pestana] = await (await fetch(devtools+'/json/list')).json();
  socket = new WebSocket(pestana.webSocketDebuggerUrl);
  await new Promise(resolve => socket.addEventListener('open', resolve, { once: true }));
  socket.addEventListener('message', event => {
    const data = JSON.parse(event.data);
    const espera = pendientes.get(data.id);
    if (espera) { pendientes.delete(data.id); if (data.error) espera.reject(Error(data.error.message)); else espera.resolve(data.result); }
  });
  await cdp('Page.enable');
  await cdp('Network.enable');
  await cdp('Network.setBlockedURLs', { urls: ['https://*','http://localhost/*'] });
  await cdp('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: temporal });
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await entrar(0, 'administracion/asignaciones');
  await hasta(() => texto('Inicia sesión'), 'visitante sin sesión');
  await ruta('mapa');
  await hasta(() => texto('Meliponarios en Valladolid'), 'resultados públicos por municipio');
  assert.equal(await evalua('document.querySelectorAll(".km-home-card").length'), 20);
  await pulsar(selector('[aria-label="Página 2"]'));
  await hasta(() => evalua('document.querySelectorAll(".km-home-card").length===3'), 'última página de tres tarjetas');
  const ficha = await evalua('document.querySelector(".km-home-card").hash.slice(1)');
  await pulsar(selector('.km-home-card'));
  await hasta(() => texto('Descripción pública fabricada'), 'ficha pública');
  assert.equal(await evalua('location.hash'), '#'+ficha);
  await ruta('meliponario/'+id(800));
  await hasta(() => texto('Ficha pública no disponible'), 'ficha no publicada');
  for (const [rolTexto, enlaces] of Object.entries(grupos)) {
    const rol = Number(rolTexto);
    await entrar(rol, 'explorar');
    await abrirMenu();
    assert.deepEqual(await evalua('[...document.querySelectorAll(".km-drawer nav a")].map(a=>a.hash.slice(1))'), enlaces);
    await tecla('Tab');
    assert(await evalua('document.activeElement.hash === "#explorar" && Boolean(document.activeElement.closest(".km-drawer"))'));
    await cerrarMenu();
    for (const destino of enlaces) {
      await abrirMenu();
      await pulsar(selector('.km-drawer a[href="#'+destino+'"]'));
      await hasta(() => evalua('location.hash==='+JSON.stringify('#'+destino)+' && !document.querySelector(".km-drawer[open]") && Boolean(document.querySelector("main h1")?.getClientRects().length)'), 'enlace '+destino);
      await abrirMenu();
      const activo = await evalua('document.querySelector(".km-drawer a[aria-current]")?.hash');
      assert.equal(activo, '#'+destino);
      await cerrarMenu();
    }
    if (rol !== 1) { await ruta('administracion/asignaciones'); await hasta(() => texto(rol ? 'Acceso restringido' : 'Inicia sesión'), 'ruta administrativa rechazada'); }
    console.log('Menú, enlaces, estados activos y ruta directa · rol', rol);
  }
  await entrar(1, 'reportes/administracion');
  await hasta(() => texto('Acciones registradas'), 'resultados de auditoría');
  await captura('auditoria-escritorio');
  await descargas();
  await abrirMenu();
  await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: 1000, y: 100, button: 'left', clickCount: 1 });
  await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 1000, y: 100, button: 'left', clickCount: 1 });
  await hasta(() => evalua('!document.querySelector(".km-drawer[open]")'), 'cierre exterior');
  console.log('Auditoría · descargas PDF y Excel, cierre exterior del menú.');
  await ruta('administracion/asignaciones');
  await seleccionar('#assignment-user', id(4));
  await seleccionar('#assignment-zone', id(109));
  await pulsar(boton('Asignar zona'));
  await hasta(() => evalua('Boolean(document.querySelector("dialog.za-dialog[open]"))'), 'confirmación de cobertura');
  await tecla('Escape');
  await hasta(() => evalua('!document.querySelector("dialog.za-dialog[open]")'), 'cerrar cobertura con Escape');
  assert.equal(periodoTerritorial, null);
  await abrirMenu(); await cerrarMenu();
  await pulsar(boton('Asignar zona'));
  await pulsar(boton('Confirmar asignación'));
  await hasta(() => texto('Zona asignada'), 'alta y recarga de cobertura');
  await pulsar(boton('Finalizar asignación'));
  await pulsar(boton('Confirmar finalización'));
  await hasta(() => texto('Asignación finalizada'), 'finalización de cobertura');
  await pulsar(boton('Historial'));
  await hasta(() => texto('Historial de asignaciones'), 'período conservado en historial');
  console.log('Asignaciones · cancelación, alta simulada, finalización y recarga de historial.');
  for (const [rol, reporte] of [[2,'investigacion'], [3,'coordinador'], [4,'trabajador']]) {
    await entrar(rol, 'reportes/'+reporte);
    await pulsar(boton('Generar reporte'));
    await hasta(() => evalua('Boolean(document.querySelector(".km-report-export[open]"))'), 'vista previa de '+reporte);
    await descargas();
    await tecla('Escape');
    await hasta(() => evalua('!document.querySelector(".km-report-export[open]")'), 'cierre de vista previa de '+reporte);
    await abrirMenu(); await cerrarMenu();
    console.log('Vista previa y descargas PDF y Excel ·', reporte);
  }
  await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 660, deviceScaleFactor: 1, mobile: false });
  await entrar(5, 'nuevo-meliponario');
  const nombre = selector('input#nombre');
  await pulsar(nombre);
  await cdp('Input.insertText', { text: 'Borrador aislado' });
  await abrirMenu();
  await pulsar(selector('.km-drawer a[href="#mis-meliponarios"]'));
  await hasta(() => evalua('Boolean(document.querySelector(".owner-page .km-dialog[open]"))'), 'confirmación al salir del formulario');
  await captura('cliente-dialogo-movil');
  await tecla('Escape');
  await hasta(() => evalua('!document.querySelector(".owner-page .km-dialog[open]")'), 'Escape en propietario');
  assert.equal(await evalua(nombre+'.value'), 'Borrador aislado');
  await abrirMenu(); await cerrarMenu();
  await abrirMenu(); await pulsar(selector('.km-drawer a[href="#mis-meliponarios"]'));
  await pulsar(boton('Salir sin guardar'));
  await hasta(() => texto('Mis meliponarios'), 'descartar y volver al listado');
  await entrar(4, 'campo/solicitudes');
  await abrirMenu(); await cerrarMenu();
  await pulsar(boton('Leer ficha'));
  await pulsar(boton('Tomar solicitud e iniciar revisión'));
  await pulsar(selector('[aria-label="Ampliar fotografía 1"]'));
  await hasta(() => evalua('document.querySelector(".km-dialog--photo img")?.naturalWidth>0'), 'ampliación visible');
  await captura('revision-fotografia-movil');
  const fotoAncho = await evalua('document.querySelector(".km-dialog--photo").getBoundingClientRect().width');
  assert(fotoAncho < 320);
  await tecla('Escape');
  await hasta(() => evalua('!document.querySelector(".km-dialog--photo[open]")'), 'Escape en fotografía');
  await abrirMenu(); await cerrarMenu();
  for (const [modo, aviso] of [['vacia','No hay fotografías'],['ausente','no está disponible'],['vencida','enlace de la fotografía venció'],['permiso','ya no tiene permiso'],['conexion','Comprueba tu conexión']]) {
    fotoModo = modo;
    await pulsar(boton('Cerrar ficha')); await pulsar(boton('Leer ficha'));
    await hasta(() => texto(aviso), modo);
  }
  fotoModo = 'disponible';
  await pulsar(boton('Volver a cargar fotografías'));
  await hasta(() => evalua('Boolean(document.querySelector("[aria-label^=Ampliar] img"))'), 'reintento de fotografías');
  await pulsar(boton('Solicitar correcciones'));
  await hasta(() => texto('Confirmar decisión'), 'diálogo de revisión');
  await tecla('Escape');
  await abrirMenu(); await cerrarMenu();
  await ruta('agenda-visitas'); await pulsar(boton('Mis asignaciones')); await pulsar(boton('Programar visita'));
  await pulsar(boton('Revisar programación')); await hasta(() => texto('Programación propuesta'), 'resumen de programación');
  await pulsar(boton('Confirmar programación')); await hasta(() => texto('Programación guardada'), 'guardado y recarga de agenda');
  await pulsar(boton('Con fecha')); await pulsar(boton('Cambiar programación')); await tecla('Escape');
  await abrirMenu(); await cerrarMenu();
  await entrar(3, 'agenda-visitas'); await pulsar(boton('Lista'));
  await pulsar('[...document.querySelectorAll("button")].find(b=>b.getClientRects().length&&b.textContent.includes("Meliponario de prueba"))');
  await hasta(() => texto('Estado de la ficha técnica'), 'detalle de visita');
  await pulsar(boton('Consultar historial'));
  await hasta(() => texto('Acontecimientos sin fecha de registro'), 'historial sin fecha');
  assert.deepEqual(await evalua('[...document.querySelectorAll("ol.km-timeline h4")].map(x=>x.textContent)'), ['Asignación registrada', 'Programación registrada', 'Cambio de programación']);
  assert(await texto('Programación anterior')); assert(await texto('Programación nueva'));
  assert(await evalua('document.querySelector(".km-record-note p").textContent===' + JSON.stringify(comentario)));
  await captura('agenda-historial-movil');
  assert(await evalua('document.documentElement.scrollWidth === document.documentElement.clientWidth'));
  await evalua('document.documentElement.style.fontSize="200%"');
  assert(await evalua('document.documentElement.scrollWidth === document.documentElement.clientWidth'),
    'Desbordamiento al ampliar el texto al 200 %: ' + JSON.stringify(await evalua(
      '[...document.querySelectorAll("body *")].filter(e=>e.getBoundingClientRect().right>document.documentElement.clientWidth+1).slice(0,10).map(e=>[e.tagName,e.className,e.textContent.slice(0,32),e.getBoundingClientRect().right])')));
  await evalua('document.documentElement.style.fontSize=""');
  await pulsar(selector('[aria-label="Opciones de cuenta"]')); await pulsar(boton('Cerrar sesión'));
  await hasta(() => texto('Inicia sesión'), 'ruta tras cierre de sesión');
  await entrar(2, 'campo/solicitudes');
  await hasta(() => texto('Acceso restringido'), 'acceso tras cambio de cuenta');
  await entrar(4, 'campo/solicitudes', true);
  await hasta(() => texto('Cuenta inactiva'), 'cuenta inactiva');
  console.log('Chromium · revisión básica y galería, Escape, programación, cronología, texto al 200%, cierre y cambio de cuenta.');
  console.log('Capturas y descargas simuladas en ' + temporal);
} finally {
  socket?.close(); chrome.kill(); await servidor.close();
}

