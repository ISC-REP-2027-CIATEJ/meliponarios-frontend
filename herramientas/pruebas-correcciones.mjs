import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as esperar } from 'node:timers/promises';
import { createServer } from 'vite';
import { hoyMexico } from '../src/features/visits/fechasVisita.mjs';
import { actorAuditoria, eventoAuditoria, exportacionAuditoria } from '../tests/fixtures/auditoria.mjs';
import { registroInventario, respuestaSnapshot } from '../tests/fixtures/reportesBackend.mjs';

const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const cuenta = (rol, inactiva = false, alterna = false) => ({
  id: rol === 1 ? actorAuditoria : id(inactiva ? 14 : alterna ? rol * 11 : rol), aud: 'authenticated', role: 'authenticated',
  email: 'cuenta' + rol + '@kaabmap.test', app_metadata: {}, user_metadata: {},
});
const tokenParte = dato => Buffer.from(JSON.stringify(dato)).toString('base64url');
let foto = { id: id(103), posicion: 1, ruta_storage: id(102) + '/' + id(103) + '.png', descripcion: 'Vista de las cajas' };
let fotoPropietaria = null;
const privado = { id: id(150), responsable_principal_id: id(5), nombre: 'Borrador privado de Cliente A',
  localidad_id: id(110), visibilidad: 'privado', estado_operativo: 'activo', fecha_actualizacion: '2026-12-03T06:00:00Z' };
const borradoresGuardados = [];
let escriturasBorrador = 0;
const revisionesBasicas = [];
let estadoBasico = 'borrador';
let creadoRegistroRevision = false;
const solicitud = { id: id(101), meliponario_id: id(102), nombre: 'Meliponario de prueba', estado: 'enviada',
  localidad: 'Popolá', municipio: 'Valladolid', numero_intento: 1, fecha_envio: '2026-12-03T06:00:00Z',
  coordenadas: [20.71, -88.19], abejas: [{ especieId: id(108), nombre: 'Melipona beecheii', cajas: 2, jobones: 1 }] };
const registroRevision = { ...privado, id: solicitud.meliponario_id, nombre: solicitud.nombre,
  ofrece_venta_miel: false, ofrece_visitas: true };
let corregido = false;
let primeraVisita = null;
const equipoRevision = { id: id(181), nombre: 'Equipo Oriente de prueba', zona_id: id(109), coordinador_id: id(3), activo: true };
const trabajadorRevision = { grupo_id: equipoRevision.id, usuario_id: id(4), nombre: 'Trabajadora', apellidos: 'de prueba', activo: true };
const estadoSolicitud = () => ({ ...solicitud, estado: estadoBasico, trabajador_revisor_id: tomada ? id(4) : null });
const rutaManual = '/documentos/manual-usuario-kaabmap.pdf';
const archivoManual = new URL('../public' + rutaManual, import.meta.url);
const pdfManual = existsSync(archivoManual) ? readFileSync(archivoManual) : null;
let manualModo = 'ausente';
const navegacionesManual = [];
const hoy = hoyMexico();
const publicos = Array.from({ length: 23 }, (_, i) => ({
  id: id(300 + i), nombre: 'Meliponario público ' + String(i + 1).padStart(2, '0'), descripcion: 'Descripción pública fabricada',
  municipio: 'Valladolid', localidad: 'Popolá', latitud: 20.71 + i * .0001, longitud: -88.19 + i * .0001,
  nombre_contacto: 'Contacto de prueba', telefono_contacto: '9991234567',
  categoria_marcador: 'venta_miel', ofrece_venta_miel: true, ofrece_visitas: false, informacion_tecnica_verificada: true,
}));
let publicosVisibles = publicos;
const galeriaPublica = [1, 2, 3].map(posicion => ({ id: id(390 + posicion), posicion,
  ruta_storage: publicos[2].id + '/vista-' + posicion + '.png', descripcion: 'Vista pública ' + posicion }));
let galeriaPublicaModo = 'normal';
let filtroPublicoPrueba = false;
const perfilesPrueba = new Map();
const archivosPerfil = new Map();
let dialogoAceptar = true;
let tokensRevocados = false;
let falloCuentas = false;
let falloPerfil = false;
let escriturasPerfil = 0;
const cambiosCuentas = [];
let auditoriaPrueba = null;
let investigacionPrueba = null;
const offsetsInvestigacion = [];
const avatar = usuario => 'perfiles/' + usuario + '/avatar.png';
const directorio = Array.from({ length: 11 }, (_, i) => ({
  id: id(30 + i), nombre: ['Coordinadora', 'Sin avatar', 'Archivo ausente'][i] || 'Persona ' + (i + 1),
  apellidos: 'de prueba', rol_id: i === 0 ? 3 : 5, activo: true, fecha_creacion: '2026-12-01T00:00:00Z',
  foto_perfil_storage: [0, 2, 10].includes(i) ? avatar(id(30 + i)) : null,
}));
const bajas = [0, 1].map((i) => ({ solicitud_id: id(60 + i), meliponario_id: publicos[i].id,
  nombre_meliponario: publicos[i].nombre, cliente_nombre: 'Cliente', cliente_apellidos: 'de prueba',
  motivo: 'Comentario del propietario · CDMX', fecha_solicitud: '2026-12-01T14:00:00Z',
  estado: 'pendiente', comentario: null }));
let escriturasBaja = 0;
let contratoBajaDisponible = true;
let intentosBajaCliente = 0;
const descargasAvatar = [];
const comentario = 'Primera línea del motivo.\n' + 'DetalleLargo'.repeat(32);
const visita = { asignacion_id: id(106), meliponario_id: id(102), nombre_meliponario: solicitud.nombre,
  fecha_programada: hoy, hora_programada: '11:30:00', localidad_nombre: 'Popolá', trabajador_nombre: 'Trabajadora de prueba',
  tipo_visita: 'seguimiento', estado_asignacion: 'asignada', estado_formulario: 'en_revision', motivo_asignacion: comentario };
let fotoModo = 'disponible', tomada = false, programada = false, periodoTerritorial = null;
const url = 'http://127.0.0.1:43175';
const consultas = [];
const png = readFileSync(new URL('../public/images/meliponarios/cajas.png', import.meta.url));
const especieMedios = { id: id(108), nombre_cientifico: 'Melipona beecheii', nombre_comun: 'Xunán kab',
  activo: true, imagen_storage: null, audio_storage: null, fecha_creacion: '2026-12-01T00:00:00Z',
  fecha_actualizacion: '2026-12-01T00:00:00Z' };
const objetosEspecie = new Set();

async function servicio(req, res, next) {
  const peticion = new URL(req.url, url);
  if (peticion.pathname === rutaManual) {
    if (manualModo === 'archivo') {
      if (req.headers['sec-fetch-mode'] === 'navigate')
        res.once('finish', () => navegacionesManual.push({ status: res.statusCode, tipo: res.getHeader('content-type') }));
      return next();
    }
    res.statusCode = manualModo === 'ausente' ? 404 : 200;
    res.setHeader('content-type', 'text/html');
    res.setHeader('cache-control', 'no-store');
    return res.end('<!doctype html><title>Fallback SPA de prueba</title>');
  }
  if (!/^\/(?:auth|rest|storage|functions)\/v1\//.test(peticion.pathname)) return next();
  const nombre = peticion.pathname.split('/').at(-1);
  const payload = req.headers.authorization?.split('.')[1];
  let claims;
  try { claims = payload ? JSON.parse(Buffer.from(payload, 'base64url')) : {}; } catch { claims = {}; }
  const rol = Number(claims.fixtureRole || 0);
  const perfil = { id: claims.sub, rol_id: rol, activo: !claims.inactiva, nombre: 'Cuenta', apellidos: String(rol) };
  const perfilActual = perfilesPrueba.get(claims.sub) ?? perfil;
  const [codigo, datos] = await (async () => {
    const prefijoPerfil = '/storage/v1/object/kaabmap-perfiles/';
    if (req.method === 'POST' && peticion.pathname.startsWith(prefijoPerfil)) {
      const ruta = peticion.pathname.slice(prefijoPerfil.length);
      if (!rol || !ruta.startsWith('perfiles/' + claims.sub + '/')) return [403, { code: '42501' }];
      const partes = [];
      for await (const bloque of req) partes.push(bloque);
      const campos = await new Response(Buffer.concat(partes), { headers: { 'Content-Type': req.headers['content-type'] } }).formData();
      const archivo = [...campos.values()].find(valor => typeof valor !== 'string');
      assert(archivo?.size);
      archivosPerfil.set(ruta, { bytes: Buffer.from(await archivo.arrayBuffer()), tipo: archivo.type });
      return [200, { Id: id(393), Key: 'kaabmap-perfiles/' + ruta }];
    }
    if (req.method === 'POST' && peticion.pathname === '/storage/v1/object/kaabmap-meliponarios/' + foto.ruta_storage) {
      if (claims.sub !== id(5) || estadoBasico !== 'borrador') return [403, { code: '42501' }];
      const partes = [];
      for await (const bloque of req) partes.push(bloque);
      const datosSubidos = await new Response(Buffer.concat(partes), {
        headers: { 'Content-Type': req.headers['content-type'] },
      }).formData();
      fotoPropietaria = [...datosSubidos.values()].find(valor => typeof valor !== 'string');
      assert(fotoPropietaria?.size > 0);
      return [200, { Id: foto.id, Key: 'kaabmap-meliponarios/' + foto.ruta_storage }];
    }
    const prefijoEspecies = '/storage/v1/object/kaabmap-especies/';
    if (req.method === 'POST' && peticion.pathname.startsWith(prefijoEspecies)) {
      if (rol !== 1 || claims.aal !== 'aal2') return [403, { code: '42501' }];
      const ruta = peticion.pathname.slice(prefijoEspecies.length);
      assert(ruta.startsWith('especies/' + especieMedios.id + '/'));
      let bytes = 0;
      for await (const bloque of req) bytes += bloque.length;
      assert(bytes > 0);
      objetosEspecie.add(ruta);
      return [200, { Id: id(210), Key: 'kaabmap-especies/' + ruta }];
    }
    if (peticion.pathname === '/storage/v1/object/public/kaabmap-especies/' + especieMedios.imagen_storage)
      return [200, png];
    let entrada = {};
    for await (const bloque of req) entrada = Buffer.concat([Buffer.isBuffer(entrada) ? entrada : Buffer.alloc(0), bloque]);
    if (Buffer.isBuffer(entrada)) entrada = JSON.parse(entrada.toString() || '{}');
    consultas.push(nombre);
    if (nombre === 'user') return tokensRevocados ? [401, { code: 'bad_jwt', message: 'Sesión revocada de prueba' }]
      : [200, cuenta(rol, claims.inactiva, claims.alterna)];
    if (nombre === 'logout') return [204, null];
    if (nombre === 'admin-accounts') {
      if (rol !== 1 || claims.aal !== 'aal2') return [403, { message: 'Forbidden' }];
      const { action, userId, ...valores } = entrada;
      cambiosCuentas.push(action);
      const usuario = directorio.find(fila => fila.id === userId);
      const enlace = url + '/reset-password?token_hash=fixture&type=recovery';
      if (action === 'create') {
        assert(valores.emailVerified && valores.consentConfirmed);
        const user = { id: id(395), fecha_creacion: '2026-12-07', activo: valores.active,
          nombre: valores.nombre, apellidos: valores.apellidos, rol_id: valores.roleId, email: valores.email };
        directorio.push(user);
        return [200, { ok: true, user, setupLink: enlace }];
      }
      if (!usuario) return [404, { message: 'Not found' }];
      if (action === 'detail') return [200, { ok: true, user: usuario }];
      if (action === 'profile') Object.assign(usuario, valores);
      if (action === 'email') {
        assert(valores.emailVerified);
        usuario.email = valores.email;
        if (falloCuentas) return [503, { message: 'Servicio incierto' }];
      }
      return [200, { ok: true, user: usuario, ...(action === 'reset_password' ? { resetLink: enlace } : {}) }];
    }
    if (['admin_cambiar_rol_usuario', 'admin_cambiar_estado_usuario'].includes(nombre)) {
      const usuario = directorio.find(fila => fila.id === entrada.p_usuario_id);
      if (rol !== 1 || claims.aal !== 'aal2' || !usuario || usuario.id === claims.sub) return [403, { code: '42501' }];
      if (nombre === 'admin_cambiar_rol_usuario') usuario.rol_id = entrada.p_rol_id;
      else usuario.activo = entrada.p_activo;
      return [200, null];
    }
    if (nombre === 'kaabmap_mfa_estado') return [200, { rolId: rol, obligatorio: rol === 1,
      factorVerificado: rol === 1 && !claims.sinAal2, requiereVerificacion: Boolean(claims.sinAal2),
      aal: rol === 1 && !claims.sinAal2 ? 'aal2' : 'aal1' }];
    if (nombre === 'perfiles') {
      if (req.method === 'PATCH') {
        if (!rol || peticion.searchParams.get('id') !== 'eq.' + claims.sub) return [403, { code: '42501' }];
        assert.deepEqual(Object.keys(entrada).sort(), ['apellidos', 'nombre', 'telefono']);
        const modificado = { ...perfilActual, ...entrada };
        escriturasPerfil++;
        perfilesPrueba.set(claims.sub, modificado);
        if (falloPerfil) return [503, { message: 'No se pudo devolver la respuesta' }];
        return [200, modificado];
      }
      if (rol === 1 && peticion.searchParams.get('select')?.includes('fecha_creacion')) {
        assert(peticion.searchParams.get('select').includes('foto_perfil_storage'));
        return [200, directorio];
      }
      if (rol === 1 && auditoriaPrueba && peticion.searchParams.get('select') === 'id,nombre,apellidos,rol_id,activo')
        return [200, directorio];
      return [200, req.headers.accept?.includes('object') ? perfilActual : rol ? [perfilActual] : []];
    }
    if (nombre === 'roles') return [200, [{ id: 1, nombre: 'Administrador' }, { id: 3, nombre: 'Coordinador' }, { id: 5, nombre: 'Cliente' }]];
    if (nombre === 'admin_listar_especies') {
      if (rol !== 1 || claims.aal !== 'aal2') return [403, { code: '42501' }];
      const previa = peticion.searchParams.get('id');
      if (req.headers.accept?.includes('object')) return [200, previa === 'eq.' + especieMedios.id ? especieMedios : null];
      return [200, previa?.startsWith('gt.') ? [] : [especieMedios]];
    }
    if (nombre === 'admin_actualizar_multimedia_especie') {
      if (rol !== 1 || claims.aal !== 'aal2') return [403, { code: '42501' }];
      assert.equal(entrada.p_especie_id, especieMedios.id);
      for (const tipo of ['imagen', 'audio']) {
        if (entrada['p_quitar_' + tipo]) especieMedios[tipo + '_storage'] = null;
        if (entrada['p_' + tipo + '_storage']) {
          assert(objetosEspecie.has(entrada['p_' + tipo + '_storage']));
          especieMedios[tipo + '_storage'] = entrada['p_' + tipo + '_storage'];
        }
      }
      return [200, { especie_id: especieMedios.id, imagen_storage: especieMedios.imagen_storage, audio_storage: especieMedios.audio_storage }];
    }
    if (peticion.pathname.includes('/kaabmap-perfiles/perfiles/')) {
      assert.match(peticion.pathname, /\/object\/kaabmap-perfiles\//);
      const objetivo = peticion.pathname.split('/').at(-2);
      if (objetivo === claims.sub) {
        const archivo = archivosPerfil.get(peticion.pathname.slice(prefijoPerfil.length));
        if (!archivo) return [404, { message: 'Object not found' }];
        res.setHeader('content-type', archivo.tipo);
        return [200, archivo.bytes];
      }
      if (rol !== 1) return [403, { code: '42501' }];
      descargasAvatar.push(objetivo);
      return objetivo === id(32) ? [404, { message: 'Object not found' }] : [200, png];
    }
    if (['actualizar_mi_foto_perfil', 'quitar_mi_foto_perfil'].includes(nombre)) {
      if (!rol || !perfilActual.activo) return [403, { code: '42501' }];
      const ruta = nombre === 'actualizar_mi_foto_perfil' ? entrada.p_ruta_storage : null;
      if (ruta && (!ruta.startsWith('perfiles/' + claims.sub + '/') || !archivosPerfil.has(ruta))) return [403, { code: '42501' }];
      perfilesPrueba.set(claims.sub, { ...perfilActual, foto_perfil_storage: ruta });
      return [200, ruta];
    }
    if (nombre === 'admin_bandeja_desactivaciones_meliponario') {
      const offset = Number(peticion.searchParams.get('offset') || '0');
      return rol === 1 ? [200, offset ? [] : bajas.filter(fila => fila.estado === 'pendiente')] : [403, { code: '42501' }];
    }
    if (nombre === 'cliente_solicitar_desactivacion_meliponario') {
      intentosBajaCliente++;
      if (claims.sub !== id(5) || entrada.p_meliponario_id !== registroRevision.id)
        return [403, { code: '42501' }];
      assert([...entrada.p_motivo].length >= 10 && [...entrada.p_motivo].length <= 1000);
      if (bajas.some(fila => fila.meliponario_id === registroRevision.id && fila.estado === 'pendiente'))
        return [409, { code: '23505' }];
      bajas.push({ solicitud_id: id(398), meliponario_id: registroRevision.id, nombre_meliponario: registroRevision.nombre,
        cliente_nombre: 'Cliente', cliente_apellidos: 'de prueba', motivo: entrada.p_motivo,
        fecha_solicitud: hoy + 'T12:30:00-06:00', estado: 'pendiente' });
      return [503, { message: 'La respuesta de alta no llegó' }];
    }
    if (nombre === 'admin_estado_retiro_baja') {
      if (!contratoBajaDisponible) return [404, { code: 'PGRST202' }];
      const baja = bajas.find(fila => fila.solicitud_id === entrada.p_solicitud_id);
      const aprobada = baja?.estado === 'aprobada';
      return rol === 1 ? [200, baja ? [{ version_contrato: 2, meliponario_id: baja.meliponario_id,
        estado_operativo: aprobada ? 'inactivo' : 'activo', visibilidad: aprobada ? 'privado' : 'publico',
        publicacion_bloqueada: aprobada, estado_solicitud: baja.estado, comentario_resolucion: baja.comentario }] : []] : [403, { code: '42501' }];
    }
    if (nombre === 'admin_resolver_desactivacion_meliponario') {
      assert.equal(rol, 1);
      escriturasBaja++;
      const baja = bajas.find(fila => fila.solicitud_id === entrada.p_solicitud_id);
      if (baja?.estado !== 'pendiente') return [400, { code: '22023' }];
      baja.estado = entrada.p_decision === 'aprobar' ? 'aprobada' : 'rechazada';
      baja.comentario = entrada.p_comentario;
      // Se ejecutó la resolución, pero el navegador perdió la respuesta.
      return [503, { code: 'UNCONFIRMED' }];
    }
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
    if (nombre === 'km_campo_bandeja') {
      const filtro = ['enviada', 'en_revision'].includes(estadoBasico) ? 'pendientes' : estadoBasico;
      const visible = entrada.p_estado === filtro && !entrada.p_offset;
      return [200, { rol_id: rol, zonas: [{ nombre: 'Oriente' }], total: Number(visible),
        solicitudes: visible ? [estadoSolicitud()] : [],
        contadores: Object.fromEntries(['pendientes', 'correccion', 'aprobada', 'rechazada'].map(estado => [estado, Number(estado === filtro)])) }];
    }
    if (nombre === 'km_campo_ficha') return [200, { ...estadoSolicitud(), revisiones: revisionesBasicas, descripcion: registroRevision.descripcion || comentario }];
    if (nombre === 'tomar_solicitud_territorial') {
      if (claims.sub !== id(4) || estadoBasico !== 'enviada') return [403, { code: '42501' }];
      assert.equal(entrada.p_solicitud_id, solicitud.id);
      tomada = true; estadoBasico = 'en_revision';
      return [200, solicitud.id];
    }
    if (nombre === 'resolver_solicitud_territorial') {
      if (claims.sub !== id(4) || !tomada || estadoBasico !== 'en_revision') return [403, { code: '42501' }];
      assert.equal(entrada.p_solicitud_id, solicitud.id);
      assert(['solicitar_correccion', 'aprobar'].includes(entrada.p_decision));
      estadoBasico = entrada.p_decision === 'aprobar' ? 'aprobada' : 'correccion';
      revisionesBasicas.push({ id: id(170 + revisionesBasicas.length), decision: entrada.p_decision,
        comentario: entrada.p_comentario, fecha: '2026-12-04T14:00:00Z' });
      return [200, solicitud.id];
    }
    if (nombre === 'obtener_solicitud_basica_territorial') {
      if (claims.sub !== id(4) || estadoBasico !== 'en_revision' || fotoModo === 'permiso') return [403, { code: '42501' }];
      if (fotoModo === 'espera') await esperar(400);
      return [200, { solicitud: estadoSolicitud(), meliponario: { id: solicitud.meliponario_id },
        imagenes: fotoModo === 'vacia' || !fotoPropietaria ? [] : [foto] }];
    }
    if (peticion.pathname.startsWith('/storage/v1/object/sign/')) {
      if (req.method === 'POST' && Array.isArray(entrada.paths)) {
        return [200, entrada.paths.map(path => galeriaPublicaModo === 'ausente' && path === galeriaPublica[2].ruta_storage
          ? { path, error: 'Object not found' }
          : { path, signedURL: '/object/sign/kaabmap-meliponarios/' + path + '?token='
            + (galeriaPublicaModo === 'vencida' && path === galeriaPublica[0].ruta_storage ? 'vencido' : 'prueba') })];
      }
      if (req.method === 'POST') return [200, { signedURL: '/object/sign/kaabmap-meliponarios/' + foto.ruta_storage + '?token=prueba' }];
      if (galeriaPublica.some(fila => peticion.pathname.endsWith('/' + fila.ruta_storage))) res.setHeader('cache-control', 'no-store');
      if (galeriaPublicaModo === 'vencida' && peticion.pathname.endsWith('/' + galeriaPublica[0].ruta_storage))
        return [400, { message: 'Token expired' }];
      if (fotoModo === 'vencida') return [400, { message: 'Token expired' }];
      if (fotoModo === 'ausente') return [404, { message: 'Object not found' }];
      if (fotoModo === 'conexion') return [503, { message: 'Simulación sin conexión' }];
      if (peticion.pathname.endsWith('/' + foto.ruta_storage) && fotoPropietaria) {
        res.setHeader('content-type', fotoPropietaria.type);
        return [200, Buffer.from(await fotoPropietaria.arrayBuffer())];
      }
      return [200, png];
    }
    const offset = Number(peticion.searchParams.get('offset') || String(req.headers.range || '0').split('-')[0]);
    if (auditoriaPrueba && ['admin_consultar_bitacora', 'admin_exportar_bitacora'].includes(nombre)) {
      assert.equal(rol, 1);
      assert.equal(claims.aal, 'aal2');
      const filtrados = auditoriaPrueba.filter(evento => (!entrada.p_actor_id || evento.actor_id === entrada.p_actor_id)
        && (!entrada.p_accion || evento.accion === entrada.p_accion) && (!entrada.p_tabla || evento.tabla === entrada.p_tabla)
        && Date.parse(evento.ocurrido_en) >= Date.parse(entrada.p_desde) && Date.parse(evento.ocurrido_en) < Date.parse(entrada.p_hasta));
      if (nombre === 'admin_exportar_bitacora') return [200, exportacionAuditoria({ formato: entrada.p_formato, eventos: filtrados,
        eventos_coincidentes: filtrados.length, eventos_exportados: filtrados.length, generado_en: '2026-12-07T12:25:00Z' })];
      const siguientes = filtrados.filter(evento => entrada.p_antes_de_id == null || evento.id < Number(entrada.p_antes_de_id));
      const eventos = siguientes.slice(0, entrada.p_limite);
      return [200, { eventos, siguiente_antes_de_id: siguientes.length > eventos.length ? eventos.at(-1).id : null }];
    }
    if (nombre === 'admin_consultar_bitacora') return [200, { eventos: [eventoAuditoria({ ocurrido_en: entrada.p_desde })], siguiente_antes_de_id: null }];
    if (nombre === 'admin_exportar_bitacora') return [200, exportacionAuditoria({ formato: entrada.p_formato, eventos: [eventoAuditoria({ ocurrido_en: entrada.p_desde })] })];
    if (nombre === 'investigador_inventario_territorial_snapshot') {
      if (investigacionPrueba) {
        offsetsInvestigacion.push(entrada.p_offset);
        if (entrada.p_offset === 0) investigacionPrueba.fecha = Date.now();
        return [200, { ...respuestaSnapshot(investigacionPrueba.filas, entrada),
          fechaConsulta: new Date(investigacionPrueba.fecha).toISOString(),
          expiraEn: new Date(investigacionPrueba.fecha + investigacionPrueba.duracion).toISOString(),
        }];
      }
      return [200, { ...respuestaSnapshot([registroInventario(1)], entrada),
        fechaConsulta: new Date().toISOString(), expiraEn: new Date(Date.now() + 1800000).toISOString() }];
    }
    if (nombre === 'trabajador_programar_visita_tecnica') {
      assert.equal(rol, 4);
      if (primeraVisita && entrada.p_asignacion_id === primeraVisita.asignacion_id) {
        primeraVisita.fecha_programada = entrada.p_fecha_programada;
        primeraVisita.hora_programada = entrada.p_hora_programada;
        return [200, primeraVisita.asignacion_id];
      }
      programada = true; return [200, visita.asignacion_id];
    }
    if (offset > 0) return [200, []];
    if (nombre === 'revisiones_solicitud' && claims.sub === id(5))
      return [200, peticion.searchParams.get('solicitud_id') === 'eq.' + solicitud.id ? revisionesBasicas : []];
    if (nombre === 'reservar_imagen_meliponario') {
      if (claims.sub !== id(5) || estadoBasico !== 'borrador' || !creadoRegistroRevision) return [403, { code: '42501' }];
      assert.equal(entrada.p_meliponario_id, registroRevision.id);
      const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[entrada.p_tipo_mime];
      assert(extension);
      foto = { ...foto, ruta_storage: registroRevision.id + '/' + foto.id + '.' + extension, descripcion: entrada.p_descripcion };
      return [200, foto];
    }
    if (nombre === 'enviar_registro_basico') {
      if (claims.sub !== id(5) || !creadoRegistroRevision || !fotoPropietaria || estadoBasico !== 'borrador') return [403, { code: '42501' }];
      assert.equal(entrada.p_meliponario_id, registroRevision.id);
      estadoBasico = 'enviada';
      return [200, solicitud.id];
    }
    if (nombre === 'reenviar_registro_corregido') {
      if (claims.sub !== id(5) || estadoBasico !== 'correccion' || !corregido) return [403, { code: '42501' }];
      assert.equal(entrada.p_meliponario_id, registroRevision.id);
      tomada = false; estadoBasico = 'enviada';
      return [200, solicitud.id];
    }
    if (nombre === 'guardar_formulario_meliponario') {
      if (claims.sub !== privado.responsable_principal_id) return [403, { code: '42501' }];
      if (entrada.p_meliponario_id === null && entrada.p_datos.nombre === solicitud.nombre && !creadoRegistroRevision) {
        assert.equal(entrada.p_datos.localidad_id, id(110));
        assert.deepEqual(entrada.p_datos.especies, [{ especie_id: id(108), cantidad_cajas: 2, cantidad_jobones: 1 }]);
        assert(entrada.p_datos.ubicacion);
        Object.assign(registroRevision, entrada.p_datos);
        creadoRegistroRevision = true;
        return [200, registroRevision.id];
      }
      if (entrada.p_meliponario_id === registroRevision.id && estadoBasico === 'correccion') {
        Object.assign(registroRevision, entrada.p_datos);
        corregido = true;
        return [200, registroRevision.id];
      }
      const anterior = borradoresGuardados.find(fila => fila.id === entrada.p_meliponario_id);
      if (entrada.p_meliponario_id && !anterior) return [403, { code: '42501' }];
      assert.equal(entrada.p_datos.localidad_id, id(110));
      const fila = anterior ?? { ...privado, id: id(152) };
      Object.assign(fila, entrada.p_datos);
      if (!anterior) borradoresGuardados.push(fila);
      escriturasBorrador++;
      return [200, fila.id];
    }
    if (nombre === 'meliponarios') {
      const filtroId = peticion.searchParams.get('id');
      const filas = claims.sub === privado.responsable_principal_id &&
        peticion.searchParams.get('responsable_principal_id') === 'eq.' + claims.sub
        ? [privado, ...(creadoRegistroRevision ? [registroRevision] : []), ...borradoresGuardados]
          .filter(fila => !filtroId || filtroId === 'eq.' + fila.id) : [];
      return [200, req.headers.accept?.includes('object') ? filas[0] ?? null : filas];
    }
    if (nombre === 'solicitudes_meliponario' && claims.sub === privado.responsable_principal_id) {
      const filas = [privado, ...borradoresGuardados].map((fila, i) => ({
        id: id(154 + i), meliponario_id: fila.id, numero_intento: 1, estado: 'borrador',
      }));
      if (creadoRegistroRevision) filas.push(estadoSolicitud());
      const filtro = peticion.searchParams.get('meliponario_id');
      return req.headers.accept?.includes('object')
        ? [200, filas.find(fila => 'eq.' + fila.meliponario_id === filtro) ?? null] : [200, filas];
    }
    if (nombre === 'localidades') return [200, [{ id: id(110), municipio_id: id(107), nombre: 'Popolá' }]];
    if (nombre === 'meliponarios_especies_declaradas' && creadoRegistroRevision && claims.sub === id(5))
      return [200, registroRevision.especies.map((especie, i) => ({ ...especie, id: id(190 + i), meliponario_id: registroRevision.id }))];
    if (nombre === 'mis_meliponarios_mapa_privado' && creadoRegistroRevision && claims.sub === id(5))
      return [200, [{ id: registroRevision.id, ...registroRevision.ubicacion }]];
    if (nombre === 'zonas') return [200, peticion.searchParams.get('id')?.startsWith('gt.') ? [] : [
      { id: id(109), nombre: 'Oriente', codigo: 'ORI', activo: true },
    ]];
    if (nombre === 'grupos_trabajo') return [200, rol === 3 && !peticion.searchParams.get('id')?.startsWith('gt.') ? [equipoRevision] : []];
    if (nombre === 'coord_mis_grupos_trabajadores') return [200, rol === 3 ? [trabajadorRevision] : []];
    if (nombre === 'coord_trabajadores_grupo_visita') {
      assert.equal(entrada.p_grupo_id, equipoRevision.id);
      return [200, rol === 3 && estadoBasico === 'aprobada' ? [trabajadorRevision] : []];
    }
    if (nombre === 'coord_meliponarios_pendientes_visita') return [200, rol === 3 && estadoBasico === 'aprobada' && !primeraVisita ? [
      { meliponario_id: registroRevision.id, nombre: registroRevision.nombre, localidad: 'Popolá', zona_id: id(109), zona_nombre: 'Oriente' },
    ] : []];
    if (nombre === 'coord_asignar_visita_grupo') {
      if (rol !== 3 || estadoBasico !== 'aprobada' || primeraVisita) return [403, { code: '42501' }];
      assert.equal(entrada.p_meliponario_id, registroRevision.id);
      assert.equal(entrada.p_grupo_id, equipoRevision.id);
      assert.equal(entrada.p_trabajador_id, trabajadorRevision.usuario_id);
      assert.equal(entrada.p_tipo_visita, 'levantamiento_tecnico');
      primeraVisita = { ...visita, asignacion_id: id(180), estado: 'asignada', trabajador_id: id(4),
        grupo_id: equipoRevision.id, tipo_visita: entrada.p_tipo_visita, estado_formulario: null,
        fecha_programada: null, hora_programada: null, motivo_asignacion: entrada.p_motivo };
      return [200, primeraVisita.asignacion_id];
    }
    if (nombre === 'coord_consultar_visitas_tecnicas') return [200, rol === 3 && primeraVisita ? [primeraVisita] : []];
    if (nombre === 'listar_meliponarios_publicos') {
      assert.equal(rol, 0);
      return [200, publicosVisibles.filter(fila => (!entrada.p_id || entrada.p_id === fila.id) &&
        !bajas.some(baja => baja.estado === 'aprobada' && baja.meliponario_id === fila.id))];
    }
    if (filtroPublicoPrueba && nombre === 'listar_especies_meliponario_publicas') {
      const comun = entrada.p_meliponario_id === publicos[4].id ? 'Sak xiik' : 'Xunáan kab';
      return [200, peticion.searchParams.has('especie_id') ? [] : [{ especie_id: id(108), nombre_comun: comun,
        nombre_cientifico: 'Melipona beecheii', cantidad_cajas: 1, cantidad_jobones: 0 }]];
    }
    if (filtroPublicoPrueba && nombre === 'listar_productos_meliponario') {
      return [200, peticion.searchParams.has('producto_id') || entrada.p_meliponario_id !== publicos[2].id
        ? [] : [{ producto_id: id(386), producto_activo: true, nombre: 'Miel de prueba', estado: 'disponible' }]];
    }
    if (nombre === 'listar_imagenes_meliponario') {
      const registro = entrada.p_meliponario_id;
      if (rol === 5 && claims.sub === id(5)) return [200, registro === registroRevision.id && fotoPropietaria ? [foto] : []];
      assert.equal(rol, 0);
      if (registro === publicos[2].id) {
        if (galeriaPublicaModo === 'conexion') return [503, { code: 'UNAVAILABLE' }];
        return [200, galeriaPublica];
      }
      return [200, registro === publicos[0].id && bajas[0].estado !== 'aprobada'
        ? [{ ...foto, ruta_storage: registro + '/principal.png' }] : []];
    }
    if (nombre === 'municipios') return [200, [{ id: id(107), nombre: 'Valladolid' }]];
    if (nombre === 'especies') return [200, [{ id: id(108), nombre_cientifico: 'Melipona beecheii', nombre_comun: 'Xunán kab' }]];
    if (['coord_calendario_visitas_tecnicas', 'mis_visitas_tecnicas_calendario', 'cliente_mis_visitas_tecnicas'].includes(nombre)) return [200, [primeraVisita ?? visita]];
    if (nombre === 'mis_visitas_tecnicas_trabajador_detalle') return [200, primeraVisita ? (claims.sub === id(4) ? [primeraVisita] : []) : [{ ...visita,
      fecha_programada: programada ? hoy : null, hora_programada: null }]];
    if (nombre === 'coord_agenda_visitas_tecnicas') return [200, [{ meliponario_id: id(102), nombre: solicitud.nombre, localidad: 'Popolá',
      asignacion_activa_id: primeraVisita?.asignacion_id, tipo_visita_actual: primeraVisita?.tipo_visita }]];
    if (nombre === 'coord_historial_visitas_tecnicas') return [200, [{ ...visita, fecha_asignacion: '2026-12-01T14:00:00Z' }]];
    if (nombre === 'coord_historial_programacion_visitas') return [200, [
      { ...visita, fecha_cambio: '2026-12-04T14:00:00Z', fecha_anterior: hoy, hora_anterior: '09:00', fecha_nueva: hoy, hora_nueva: '11:30', motivo: comentario },
      { ...visita, fecha_cambio: '2026-12-03T14:00:00Z', fecha_nueva: hoy, hora_nueva: '09:00' },
      { ...visita, fecha_cambio: null, fecha_nueva: hoy },
    ]];
    return [200, []];
  })();
  res.statusCode = codigo;
  if (!res.hasHeader('content-type')) res.setHeader('content-type', Buffer.isBuffer(datos) ? 'image/png' : 'application/json');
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
  const timer = setTimeout(() => {
    pendientes.delete(id);
    reject(Error('Chromium no respondió a ' + method));
  }, 10000);
  pendientes.set(id, {
    resolve(value) { clearTimeout(timer); resolve(value); },
    reject(error) { clearTimeout(timer); reject(error); },
  });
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
const pasoRegistro = valor => '[...document.querySelectorAll(".owner-steps-list button")].find(b => b.textContent.endsWith(' + JSON.stringify(valor) + '))';
const pulsar = async expr => {
  await hasta(() => evalua('(()=>{const elemento='+expr+'; return Boolean(elemento?.getClientRects().length && !elemento.disabled)})()'), expr);
  await evalua('(()=>{const elemento='+expr+'; elemento?.focus(); elemento?.click()})()');
};
async function captura(nombre) {
  const { data } = await cdp('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(temporal, nombre + '.png'), Buffer.from(data, 'base64'));
}
function limpiarDescargasManual() {
  const pruebas = readdirSync(temporal).filter(nombre => /^manual-usuario-kaabmap(?: \(\d+\))?\.pdf$/.test(nombre));
  for (const nombre of pruebas) unlinkSync(join(temporal, nombre));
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
  for (const type of ['keyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', {
    type, key, code: key, windowsVirtualKeyCode: code, ...(key === 'Enter' && type === 'keyDown' ? { text: '\r' } : {}),
  });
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
async function escribir(campo, valor) {
  await hasta(() => evalua('Boolean(' + selector(campo) + ')'), 'campo ' + campo);
  await evalua(`(()=>{const campo=document.querySelector(${JSON.stringify(campo)});
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(campo),'value').set.call(campo,${JSON.stringify(valor)});
    campo.dispatchEvent(new Event('input',{bubbles:true}));})()`);
}
async function entrar(rol, destino, inactiva = false, { alterna = false, sinAal2 = false, bloqueada = false } = {}) {
  const storage = 'sb-127-auth-token';
  const usuario = cuenta(rol, inactiva, alterna);
  const ahora = Math.floor(Date.now() / 1000);
  const token = [tokenParte({ typ: 'JWT', alg: 'HS256' }), tokenParte({ sub: usuario.id, fixtureRole: rol, inactiva, alterna, sinAal2,
    exp: ahora + 3600, aal: rol === 1 && !sinAal2 ? 'aal2' : 'aal1', role: 'authenticated', aud: 'authenticated' }), 'ZmlybWE'].join('.');
  const sesion = { access_token: token, refresh_token: 'simulada', expires_at: ahora + 3600, token_type: 'bearer', user: usuario };
  await evalua(rol ? 'localStorage.setItem('+JSON.stringify(storage)+','+JSON.stringify(JSON.stringify(sesion))+')' : 'localStorage.clear()');
  const busqueda = '?prueba=' + secuencia;
  await cdp('Page.navigate', { url: url + '/' + busqueda + '#' + destino });
  await hasta(async () => await evalua('location.search==='+JSON.stringify(busqueda)) &&
    (bloqueada ? await texto('Volver a comprobar sesión') : sinAal2 ? await evalua('Boolean(document.querySelector(".km-mfa"))') :
      inactiva || !rol ? await texto(inactiva ? 'Cuenta inactiva' : 'Iniciar sesión')
      : await evalua('document.querySelector(".km-account-label")?.textContent===' + JSON.stringify(
        perfilesPrueba.get(usuario.id) ? [perfilesPrueba.get(usuario.id).nombre, perfilesPrueba.get(usuario.id).apellidos].join(' ') : 'Cuenta ' + rol))), 'sesión ' + rol);
}
const menu = '[aria-label="Abrir menú"]';
async function abrirMenu(destino = null) {
  let geometria;
  await hasta(async () => {
    geometria = await evalua(`(async () => {
    const boton = [...document.querySelectorAll(${JSON.stringify(menu)})].find(el => el.getClientRects().length);
    const panel = boton && document.getElementById(boton.getAttribute('aria-controls'));
    if (!panel || document.querySelector('dialog[open]:not(.km-drawer)')) return null;
    if (${Boolean(destino)} && panel.querySelector('a[aria-current]')?.hash !== ${JSON.stringify('#' + destino)}) return null;
    if (!panel.open) boton.click();
    await new Promise(requestAnimationFrame);
    if (!panel.isConnected || !panel.open) return null;
    const rect = panel.querySelector('.km-drawer-panel').getBoundingClientRect();
    return rect.height && { x: rect.x, y: rect.y, height: rect.height, viewport: innerHeight,
      foco: document.activeElement.getAttribute('aria-label') };
  })()`);
    return Boolean(geometria);
  }, 'menú abierto' + (destino ? ' en ' + destino : ''));
  assert.equal(geometria.x, 0);
  assert.equal(geometria.y, 0);
  assert.equal(geometria.height, geometria.viewport);
  assert.equal(geometria.foco, 'Cerrar menú');
}
async function cerrarMenu() {
  await tecla('Escape');
  await hasta(() => evalua('!document.querySelector(".km-drawer[open]") && document.activeElement.matches(".km-menu-toggle")'), 'Escape y retorno de foco');
}
const grupos = {
  0: ['explorar'],
  1: ['explorar','administracion/bajas','administracion/cobertura','territorio/equipos','administracion/asignaciones','administracion/productos','administracion/especies','reportes/administracion','administracion/usuarios','administracion/usuarios/crear','seguridad','administracion/manual-usuario'],
  2: ['explorar','investigacion','reportes/investigacion','seguridad'],
  3: ['explorar','campo/solicitudes','territorio/equipos','campo/asignaciones-tecnicas','agenda-visitas','reportes/coordinador','seguridad'],
  4: ['explorar','campo/solicitudes','campo/asignaciones-tecnicas','agenda-visitas','reportes/trabajador','seguridad'],
  5: ['explorar','mis-meliponarios','nuevo-meliponario','agenda-visitas','seguridad'],
};
const rutasProtegidas = new Map([
  ['perfil', [1, 2, 3, 4, 5]], ['seguridad', [1, 2, 3, 4, 5]],
  ['reportes', [1, 2, 3, 4]], ['investigacion/inventario', [2]], ['mi-meliponario/' + privado.id, [5]],
  ...[...new Set(Object.values(grupos).flat())].filter(ruta => !['explorar', 'seguridad'].includes(ruta))
    .map(ruta => [ruta, Object.keys(grupos).map(Number).filter(rol => grupos[rol].includes(ruta))]),
]);

try {
  const puerto = join(temporal, 'DevToolsActivePort');
  await hasta(() => existsSync(puerto), 'Chromium iniciado');
  const devtools = 'http://127.0.0.1:' + readFileSync(puerto, 'utf8').split(/\r?\n/)[0];
  let pestana;
  await hasta(async () => {
    const pestanas = await (await fetch(devtools+'/json/list')).json();
    pestana = pestanas.find(item => item.type === 'page' && item.url.startsWith(url + '/'));
    return Boolean(pestana);
  }, 'pestaña local cargada');
  socket = new WebSocket(pestana.webSocketDebuggerUrl);
  await new Promise(resolve => socket.addEventListener('open', resolve, { once: true }));
  socket.addEventListener('message', event => {
    const data = JSON.parse(event.data);
    if (data.method === 'Page.javascriptDialogOpening') {
      cdp('Page.handleJavaScriptDialog', { accept: dialogoAceptar }).catch(() => {});
    }
    const espera = pendientes.get(data.id);
    if (espera) { pendientes.delete(data.id); if (data.error) espera.reject(Error(data.error.message)); else espera.resolve(data.result); }
  });
  await cdp('Page.enable');
  await cdp('Network.enable');
  await cdp('Network.setBlockedURLs', { urls: ['https://*','http://localhost/*'] });
  await cdp('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: temporal });
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await hasta(() => evalua('location.protocol==="http:" && location.port==="43175" && document.readyState!=="loading"'), 'origen local');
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
  await ruta('explorar');
  const tarjetas = cantidad => hasta(() => evalua(`document.querySelectorAll(".km-home-card").length===${cantidad}
    && !document.querySelector("#explore-list [role=alert]")`), cantidad + ' tarjetas');
  const columnas = () => evalua('getComputedStyle(document.querySelector(".km-home-results")).gridTemplateColumns.split(" ").length');
  const marcadores = () => evalua('[...document.querySelectorAll(".kaab-marker")].map(x=>[x.title,x.style.transform])');
  for (const cantidad of [0, 1, 2, 3, 20, 21]) {
    publicosVisibles = publicos.slice(0, cantidad);
    await pulsar(selector('[aria-label="Actualizar meliponarios"]'));
    if (!cantidad) await hasta(() => texto('Aún no hay meliponarios publicados'), 'estado vacío');
    await tarjetas(Math.min(20, cantidad));
    if (cantidad === 1) {
      assert(await evalua(`Math.abs(document.querySelector(".km-home-card").offsetWidth -
        document.querySelector(".km-home-results").offsetWidth)<2 &&
        document.querySelector(".km-home-card-photo").offsetHeight<=240 &&
        Math.abs(document.querySelector(".km-home-card-photo").offsetWidth -
          document.querySelector(".km-home-card").clientWidth)<2`));
    }
    if (cantidad >= 2) assert.equal(await columnas(), 2);
    if (cantidad === 21) {
      await hasta(() => evalua('Boolean(document.querySelector(".kaab-marker"))'), 'marcadores antes de paginar');
      const antes = await marcadores();
      await pulsar(selector('[aria-label="Página 2"]'));
      await tarjetas(1);
      assert.deepEqual(await marcadores(), antes);
    }
  }
  publicosVisibles = [publicos[0], { ...publicos[1], municipio: 'Otra localidad' }, publicos[2]];
  await pulsar(selector('[aria-label="Actualizar meliponarios"]'));
  await tarjetas(3);
  assert.equal(await evalua('document.querySelectorAll(".km-home-group").length'), 2);
  await escribir('.km-home-controls input[type=search]', publicos[2].nombre);
  await tarjetas(1);
  await escribir('.km-home-controls input[type=search]', '');
  await tarjetas(3);
  const antesZoom = await marcadores();
  await pulsar(selector('.leaflet-control-zoom-in'));
  await hasta(async () => JSON.stringify(await marcadores()) !== JSON.stringify(antesZoom), 'zoom cambia encuadre');
  await pulsar(boton('Ver península'));
  await pulsar(boton('Ampliar mapa'));
  assert.equal(await evalua('getComputedStyle(document.querySelector(".km-home-catalog")).display'), 'none');
  await pulsar(boton('Reducir mapa'));
  await tarjetas(3);
  await evalua('document.querySelector(".km-home-results").scrollIntoView({block:"start"})');
  await hasta(() => evalua('[...document.querySelectorAll(".km-home-card img")].some(img=>img.naturalWidth>0 && getComputedStyle(img).objectFit==="cover")'), 'foto pública proporcionada');
  await captura('explorar-escritorio');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  await tarjetas(3);
  assert.equal(await columnas(), 1);
  assert(await evalua(`(()=>{const estilo=getComputedStyle(document.querySelector(".km-explore-switch [aria-pressed=true]"));
    return estilo.color==="rgb(255, 255, 255)" && estilo.backgroundColor.split(/[^0-9]+/).filter(Boolean).slice(0,3).every(n=>Number(n)<140)})()`));
  await captura('explorar-movil');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  publicosVisibles = publicos;
  console.log('Explorar · 0, 1, 2, 3, 20 y 21 resultados, municipios, filtros, zoom y paginación sin mover el mapa.');
  for (const [rolTexto, enlaces] of Object.entries(grupos)) {
    const rol = Number(rolTexto);
    await entrar(rol, 'explorar');
    await abrirMenu();
    assert.deepEqual(await evalua('[...document.querySelectorAll(".km-drawer nav a")].map(a=>a.hash.slice(1))'), enlaces);
    await tecla('Tab');
    assert(await evalua('document.activeElement.hash === "#explorar" && Boolean(document.activeElement.closest(".km-drawer"))'));
    await cerrarMenu();
    for (const destino of enlaces) {
      const cambiaPagina = await evalua(`location.hash !== ${JSON.stringify('#' + destino)}`);
      await evalua('void (window.cabeceraAnteriorPrueba = document.querySelector("main h1"))');
      await abrirMenu();
      await pulsar(selector('.km-drawer[open] a[href="#'+destino+'"]'));
      await hasta(() => evalua(`location.hash === ${JSON.stringify('#'+destino)} && !document.querySelector(".km-drawer[open]") &&
        Boolean(document.querySelector("main h1")?.getClientRects().length) &&
        (!${cambiaPagina} || document.querySelector("main h1") !== window.cabeceraAnteriorPrueba)`), 'enlace '+destino);
      if (destino === 'administracion/usuarios/crear') {
        await hasta(() => evalua('document.activeElement.getAttribute("aria-label")==="Cerrar formulario de cuenta"'), 'foco en el formulario automático');
        await evalua('void (window.cabeceraAnteriorPrueba = document.querySelector("main h1"))');
        await tecla('Escape');
        await hasta(() => evalua('location.hash==="#administracion/usuarios" && document.querySelector("main h1") && document.querySelector("main h1") !== window.cabeceraAnteriorPrueba'), 'Escape devuelve al directorio');
        continue;
      }
      await abrirMenu(destino);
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
  assert(await evalua(`${boton('Confirmar finalización')}.classList.contains('km-button--danger')`));
  await pulsar(boton('Confirmar finalización'));
  await hasta(() => texto('Asignación finalizada'), 'finalización de cobertura');
  await pulsar(boton('Historial'));
  await hasta(() => texto('Historial de asignaciones'), 'período conservado en historial');
  console.log('Asignaciones · cancelación, alta simulada, finalización y recarga de historial.');
  await ruta('administracion/especies');
  await hasta(() => evalua('Boolean(document.querySelector(".ce-page .km-work-banner p"))'), 'descripción de especies');
  assert.equal(await evalua('getComputedStyle(document.querySelector(".ce-page .km-work-banner p")).color'), 'rgb(255, 255, 255)');
  await captura('especies-cabecera');
  await pulsar(boton('Imagen y audio'));
  const fotoEspecie = join(temporal, 'especie-de-prueba.png');
  writeFileSync(fotoEspecie, png);
  const { root } = await cdp('DOM.getDocument');
  const { nodeId } = await cdp('DOM.querySelector', { nodeId: root.nodeId, selector: '#ce-imagen' });
  await cdp('DOM.setFileInputFiles', { nodeId, files: [fotoEspecie] });
  await pulsar(boton('Guardar imagen y audio'));
  await hasta(() => texto('Archivos de la especie actualizados'), 'foto asociada a la especie');
  assert(especieMedios.imagen_storage);
  await pulsar(boton('Imagen y audio'));
  await hasta(() => evalua('document.querySelector(".ce-dialog img")?.naturalWidth > 0'), 'previsualización tras volver a leer el catálogo');
  await captura('especie-imagen-guardada');
  await pulsar(selector('.ce-dialog input[type=checkbox]'));
  await pulsar(boton('Guardar imagen y audio'));
  await hasta(() => texto('Archivos de la especie actualizados'), 'foto desasociada de la especie');
  assert.equal(especieMedios.imagen_storage, null);
  console.log('Especies · subida, asociación, previsualización después de recargar y retirada de imagen.');
  await entrar(1, 'administracion/usuarios');
  const fotoVisible = () => evalua('[...document.querySelectorAll("#list-title ~ * .km-profile-avatar img, .km-admin-users .km-profile-avatar img")].some(img=>img.getClientRects().length && img.naturalWidth>0)');
  await hasta(fotoVisible, 'foto de coordinadora en tabla');
  assert(!descargasAvatar.includes(id(40)));
  const totalFotos = descargasAvatar.length;
  assert.equal(await evalua('document.querySelector(".km-admin-users tbody img").parentElement.getBoundingClientRect().width'), 40);
  assert.equal(await evalua('getComputedStyle(document.querySelector(".km-admin-users tbody img")).objectFit'), 'cover');
  assert.equal(await evalua('[...document.querySelectorAll(".km-admin-users tbody tr")].slice(1,3).map(fila=>fila.querySelector(".km-profile-avatar").textContent).join("")'), 'SA');
  await captura('usuarios-escritorio');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  await hasta(fotoVisible, 'foto de coordinadora en tarjeta');
  assert.equal(descargasAvatar.length, totalFotos);
  await evalua('[...document.querySelectorAll(".km-admin-users .km-profile-avatar img")].find(img=>img.getClientRects().length).scrollIntoView({block:"center"})');
  await captura('usuarios-movil');
  await pulsar(boton('Siguiente'));
  await hasta(() => descargasAvatar.includes(id(40)), 'foto de la segunda página');
  await pulsar(boton('Anterior'));
  await hasta(fotoVisible, 'foto al regresar a la primera página');
  directorio[0].foto_perfil_storage = null;
  await pulsar(boton('↻Actualizar lista'));
  await hasta(() => evalua('[...document.querySelectorAll(".km-admin-users .km-profile-avatar")].some(x=>x.getClientRects().length&&x.textContent==="C")'), 'inicial al quitar foto');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  console.log('Directorio · foto, inicial, fallo de Storage, quitar foto y descarga por página sin duplicar por diseño.');
  await ruta('administracion/bajas');
  await pulsar(boton('Ver solicitud'));
  await hasta(() => texto('Comentario del propietario · CDMX'), 'motivo del usuario conservado');
  assert(!(await texto('Solicitud registrada (CDMX)')));
  await seleccionar('dialog select', 'aprobar');
  await escribir('dialog textarea', 'Aprobación de prueba aislada');
  contratoBajaDisponible = false;
  await pulsar(boton('Confirmar resolución'));
  await hasta(() => texto('Falta la función de retiro público'), 'bloqueo sin contrato de retiro');
  assert.equal(escriturasBaja, 0);
  contratoBajaDisponible = true;
  await pulsar(boton('Confirmar resolución'));
  await pulsar(boton('Comprobar solicitud'));
  await hasta(() => texto('Retiro confirmado'), 'retiro confirmado en consulta anónima');
  assert.equal(escriturasBaja, 1);
  assert.equal(bajas[0].comentario, 'Aprobación de prueba aislada');
  await pulsar(boton('Cerrar'));
  await pulsar(boton('Ver solicitud'));
  await seleccionar('dialog select', 'rechazar');
  await escribir('dialog textarea', 'Rechazo de prueba aislada');
  await pulsar(boton('Confirmar resolución'));
  await pulsar(boton('Comprobar solicitud'));
  await hasta(() => texto('Solicitud rechazada y comentario guardado'), 'rechazo confirmado tras perder la respuesta');
  assert.equal(escriturasBaja, 2);
  await entrar(0, 'explorar');
  await tarjetas(20);
  assert(!(await texto(publicos[0].nombre)));
  await escribir('.km-home-controls input[type=search]', publicos[0].nombre);
  await tarjetas(0);
  assert.deepEqual(await marcadores(), []);
  await ruta('meliponario/'+publicos[0].id);
  await hasta(() => texto('Ficha pública no disponible'), 'URL directa retirada');
  await ruta('meliponario/'+publicos[1].id);
  await hasta(() => texto('Descripción pública fabricada'), 'rechazo conserva ficha pública');
  console.log('H05 · guardia sin contrato, aprobación y rechazo con respuesta incierta, una escritura por decisión, retiro público simulado.');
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
  await entrar(5, 'nuevo-meliponario');
  await escribir('#nombre', solicitud.nombre);
  await seleccionar('#municipioId', id(107));
  await seleccionar('#localidadId', id(110));
  await pulsar(pasoRegistro('Ubicación GPS'));
  await pulsar(selector('#ubicacion summary'));
  await escribir('#latitud', '20.71');
  await escribir('#longitud', '-88.19');
  await pulsar(pasoRegistro('Abejas'));
  await seleccionar('#tipo-abeja', id(108));
  await escribir('#cajas', '2');
  await escribir('#jobones', '1');
  await pulsar(boton('+ Agregar tipo de abeja'));
  await pulsar(boton('Guardar borrador'));
  await hasta(() => evalua('location.hash==="#mi-meliponario/' + registroRevision.id + '"'), 'alta privada de la cadena');
  await pulsar(pasoRegistro('Fotografías'));
  await hasta(() => evalua('Boolean(document.querySelector("#fotografias input[type=file]:enabled"))'), 'selector de fotos del registro guardado');
  const { root: raizCliente } = await cdp('DOM.getDocument');
  const { nodeId: archivoCliente } = await cdp('DOM.querySelector', { nodeId: raizCliente.nodeId, selector: '#fotografias input[type=file]:enabled' });
  await cdp('DOM.setFileInputFiles', { nodeId: archivoCliente, files: [fotoEspecie] });
  await pulsar(boton('Subir fotografías'));
  await hasta(async () => fotoPropietaria && await texto('1/5 espacios ocupados'), 'foto propia guardada y releída');
  await pulsar(pasoRegistro('Revisión'));
  await pulsar(boton('Enviar a revisión'));
  await pulsar(boton('Confirmar envío'));
  await hasta(() => estadoBasico === 'enviada', 'envío básico desde el propietario de prueba');
  console.log('Cliente · alta, cajas, jobón, ubicación manual, carga de foto y primer envío del mismo registro de la cadena.');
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
  const fallosRuta = [];
  for (let rol = 0; rol <= 5; rol++) {
    await entrar(rol, 'explorar');
    const denegadas = [...rutasProtegidas].filter(([, permitidos]) => !permitidos.includes(rol));
    const hallazgos = [];
    for (const [destino] of denegadas) {
      await ruta(destino);
      const esperado = rol ? 'Acceso restringido' : 'Inicia sesión';
      try {
        await hasta(() => evalua('document.querySelector("main h1")?.textContent===' + JSON.stringify(esperado)), destino);
      } catch {
        const titulo = await evalua('document.querySelector("main h1")?.textContent');
        hallazgos.push({ destino, titulo });
      }
    }
    console.log('URL protegidas · rol', rol, '·', denegadas.length - hallazgos.length, '/', denegadas.length, JSON.stringify(hallazgos));
    fallosRuta.push(...hallazgos.map(hallazgo => ({ rol, ...hallazgo })));
  }
  await entrar(1, 'administracion/usuarios', false, { sinAal2: true });
  assert(!await texto('Directorio de usuarios'));
  assert(!await evalua('Boolean(document.querySelector(".km-admin-users"))'));
  console.log('Administrador · acceso directo interceptado antes de AAL2.');
  await entrar(5, 'mis-meliponarios');
  await hasta(() => texto(privado.nombre), 'lista privada de Cliente A');
  await pulsar(selector('a[href="#mi-meliponario/' + privado.id + '"]'));
  await hasta(() => evalua('document.querySelector("input#nombre")?.value===' + JSON.stringify(privado.nombre)), 'formulario de Cliente A');
  await pulsar(selector('[aria-label="Opciones de cuenta"]')); await pulsar(boton('Cerrar sesión'));
  await hasta(() => texto('Inicia sesión'), 'salida de Cliente A desde su ficha');
  await entrar(5, 'mi-meliponario/' + privado.id, false, { alterna: true });
  await hasta(() => texto('No encontramos este registro en tu cuenta'), 'URL privada con Cliente B');
  assert(!await texto(privado.nombre));
  assert(!await evalua('Boolean(document.querySelector("input#nombre"))'));
  await ruta('mis-meliponarios');
  await hasta(() => texto('Tu primer meliponario comienza aquí'), 'lista vacía de Cliente B');
  await ruta('meliponario/' + privado.id);
  await hasta(() => texto('Ficha pública no disponible'), 'URL pública del borrador privado');
  console.log('Clientes A y B · separación de lista, formulario, URL privada y URL pública tras cambiar de sesión.');
  const manual = 'administracion/manual-usuario';
  await entrar(1, manual);
  await hasta(() => texto('Manual pendiente de publicación'), 'manual sin PDF');
  assert(!await evalua('Boolean(document.querySelector("main a[download]"))'));
  await captura('manual-pendiente');
  manualModo = 'fallback';
  await entrar(1, manual);
  await hasta(() => texto('Manual pendiente de publicación'), 'el fallback HTML con HTTP 200 no se acepta como PDF');
  assert(!await evalua('Boolean(document.querySelector("main a[download]"))'));
  if (pdfManual) {
    manualModo = 'archivo';
    await entrar(1, manual);
    const verManual = selector('main a[target="_blank"]');
    await hasta(() => evalua(verManual + '?.textContent==="Ver manual"'), 'enlace de apertura del manual');
    assert(!await texto('Manual pendiente de publicación'));
    await captura('manual-disponible');
    const respuestaManual = await fetch(url + rutaManual);
    assert.equal(respuestaManual.status, 200);
    assert.equal(respuestaManual.headers.get('content-type'), 'application/pdf');
    assert.deepEqual(Buffer.from(await respuestaManual.arrayBuffer()), pdfManual);
    const puntoManual = await evalua(`(() => {
      const enlace = ${verManual};
      enlace.scrollIntoView({ block: 'center' });
      const rect = enlace.getBoundingClientRect();
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    })()`);
    await cdp('Input.dispatchMouseEvent', { ...puntoManual, type: 'mousePressed', button: 'left', clickCount: 1 });
    await cdp('Input.dispatchMouseEvent', { ...puntoManual, type: 'mouseReleased', button: 'left', clickCount: 1 });
    await hasta(() => navegacionesManual.some(({ status, tipo }) => [200, 206].includes(status) && tipo === 'application/pdf'),
      'navegación del enlace al PDF estático');
    await cdp('Page.bringToFront');
    limpiarDescargasManual();
    await pulsar(selector('main a[download="manual-usuario-kaabmap.pdf"]'));
    const descargaManual = join(temporal, 'manual-usuario-kaabmap.pdf');
    await hasta(() => existsSync(descargaManual) && readFileSync(descargaManual).length === pdfManual.length, 'descarga íntegra del manual');
    assert.deepEqual(readFileSync(descargaManual), pdfManual);
    console.log('M01 · PDF estático original disponible, apertura PDF, descarga idéntica, ausencia y rechazo del fallback.');
  } else {
    console.log('Manual · acceso administrativo, ausencia y rechazo del fallback HTML. PDF definitivo pendiente.');
  }
  await entrar(5, 'nuevo-meliponario');
  await pulsar(boton('Guardar borrador'));
  assert.equal(escriturasBorrador, 0);
  await escribir('#nombre', 'Borrador guardado desde Chromium');
  await seleccionar('#municipioId', id(107));
  await seleccionar('#localidadId', id(110));
  await pulsar(boton('Guardar borrador'));
  await hasta(() => evalua('location.hash==="#mi-meliponario/' + id(152) + '"'), 'borrador nuevo con identificador');
  await ruta('mis-meliponarios');
  await hasta(() => texto('Borrador guardado desde Chromium'), 'borrador recuperado en la lista');
  await pulsar(selector('a[href="#mi-meliponario/' + id(152) + '"]'));
  await hasta(() => evalua('document.querySelector("#nombre")?.value==="Borrador guardado desde Chromium"'), 'datos recuperados');
  await escribir('#nombre', 'Borrador actualizado desde Chromium');
  await pulsar(boton('Guardar borrador'));
  await hasta(async () => escriturasBorrador === 2 &&
    !await texto('Tienes cambios por guardar'), 'edición de borrador confirmada');
  assert.equal(escriturasBorrador, 2);
  assert.equal(borradoresGuardados.length, 1);
  await ruta('mis-meliponarios');
  await hasta(() => texto('Borrador actualizado desde Chromium'), 'datos actualizados en la lista');
  console.log('Cliente · validación, alta, recuperación y edición de borrador con un único UUID.');
  for (const [rol, alterna, aviso] of [[3, false, 'La resolución corresponde al trabajador'], [4, true, 'Solo su revisor puede resolverla']]) {
    await entrar(rol, 'campo/solicitudes', false, { alterna });
    await pulsar(boton('Leer ficha'));
    await hasta(() => texto(aviso), 'consulta sin decisión · rol ' + rol);
    assert(!await texto('Aprobar solicitud'));
    assert(!await texto('Solicitar correcciones'));
  }
  await entrar(4, 'campo/solicitudes');
  await pulsar(boton('Leer ficha'));
  const comprobaciones = `[...document.querySelectorAll('section[aria-label="Ficha de solicitud"] input[type=checkbox]')]`;
  await hasta(() => evalua(comprobaciones + '.length===4'), 'cuatro comprobaciones de aprobación');
  await pulsar(selector('[aria-label="Ampliar fotografía 1"]'));
  await hasta(() => evalua('document.querySelector(".km-dialog--photo img")?.naturalWidth>0'), 'foto disponible en la solicitud válida');
  await tecla('Escape');
  await hasta(() => evalua('!document.querySelector(".km-dialog--photo[open]")'), 'cierre de la galería');
  await evalua(comprobaciones + '.forEach(control => control.click())');
  assert(await evalua(comprobaciones + '.every(control => control.checked)'));
  assert.equal(await evalua(boton('Aprobar solicitud') + '.disabled'), false);
  await pulsar(boton('Solicitar correcciones'));
  const nota = 'Corrige las cantidades.\nConserva esta segunda línea.';
  await escribir('#review-note', nota);
  await pulsar(boton('Confirmar decisión'));
  await hasta(() => revisionesBasicas[0]?.comentario === nota && evalua('!document.querySelector("#review-decision-title")'), 'corrección confirmada');
  await entrar(5, 'mi-meliponario/' + registroRevision.id);
  await hasta(() => evalua('Boolean(document.querySelector("#descripcion:enabled"))'), 'formulario del propietario en corrección');
  await escribir('#descripcion', 'Descripción actualizada por el propietario tras la devolución.');
  await pulsar(boton('Guardar borrador'));
  await hasta(async () => corregido && !await texto('Tienes cambios por guardar'), 'corrección del mismo meliponario guardada');
  await pulsar(pasoRegistro('Revisión'));
  await hasta(() => texto('Conserva esta segunda línea.'), 'observación original para Cliente A');
  await pulsar(boton('Reenviar registro corregido'));
  await pulsar(boton('Confirmar envío'));
  await hasta(() => estadoBasico === 'enviada', 'reenvío del mismo meliponario');
  await entrar(4, 'campo/solicitudes');
  await pulsar(boton('Leer ficha'));
  await pulsar(boton('Tomar solicitud e iniciar revisión'));
  await hasta(() => evalua(comprobaciones + '.length===4'), 'revisión de la solicitud reenviada');
  await hasta(() => evalua('Boolean(document.querySelector(\'[aria-label="Ampliar fotografía 1"]\'))'), 'galería autorizada tras tomar de nuevo');
  await evalua(comprobaciones + '.forEach(control => control.click())');
  await pulsar(boton('Aprobar solicitud'));
  assert(await texto('Esta decisión no confirma su publicación'));
  const aprobacion = 'Validación básica aprobada después de corregir el registro.';
  await escribir('#review-note', aprobacion);
  const confirmar = boton('Confirmar decisión');
  const antesDeAprobar = consultas.filter(nombre => nombre === 'resolver_solicitud_territorial').length;
  await evalua(`(() => { const b = ${confirmar}; b.click(); b.click(); })()`);
  await hasta(() => texto('Decisión registrada'), 'resultado de aprobación del mismo registro');
  assert.equal(estadoBasico, 'aprobada');
  assert.equal(consultas.filter(nombre => nombre === 'resolver_solicitud_territorial').length, antesDeAprobar + 1);
  assert.equal(revisionesBasicas.at(-1).comentario, aprobacion);
  await captura('aprobacion-basica-confirmada');
  await entrar(5, 'mis-meliponarios');
  await hasta(() => texto('Registro básico aprobado'), 'aprobación releída por el cliente');
  await entrar(0, 'meliponario/' + registroRevision.id);
  await hasta(() => texto('Ficha pública no disponible'), 'la aprobación básica mantiene privado el registro');
  assert(!await texto(aprobacion));
  console.log('Campo · devolución, edición, reenvío y aprobación del mismo meliponario. Un solo envío pese al doble clic y ficha pública ausente.');
  await entrar(3, 'campo/asignaciones-tecnicas');
  await pulsar(boton('Asignar equipo y trabajador'));
  await seleccionar('label:has(option[value="' + equipoRevision.id + '"]) select', equipoRevision.id);
  await seleccionar('label:has(option[value="' + trabajadorRevision.usuario_id + '"]) select', trabajadorRevision.usuario_id);
  await escribir('textarea[required]', 'Primera visita tras confirmar la corrección del registro.');
  await pulsar(boton('Revisar asignación'));
  await pulsar(boton('Confirmar'));
  await hasta(() => texto('Visita asignada'), 'primera visita enlazada a la aprobación');
  assert.equal(primeraVisita.meliponario_id, registroRevision.id);
  await pulsar('[...document.querySelectorAll("button")].find(b => b.textContent.includes("Asignaciones vigentes"))');
  await hasta(() => texto('Cancelar asignación'), 'cancelación disponible en la asignación vigente');
  assert(!await texto('Cambiar trabajador'));
  await entrar(4, 'agenda-visitas');
  await pulsar(boton('Mis asignaciones'));
  await pulsar(boton('Programar visita'));
  await escribir('dialog input[type=time]', '10:30');
  await pulsar(boton('Revisar programación'));
  await pulsar(boton('Confirmar programación'));
  await hasta(() => texto('Programación guardada'), 'primera visita programada por su responsable');
  await pulsar(boton('Con fecha'));
  await pulsar(boton('Cambiar programación'));
  await escribir('dialog input[type=time]', '11:30');
  await pulsar(boton('Revisar programación'));
  await pulsar(boton('Confirmar programación'));
  await hasta(() => primeraVisita?.hora_programada === '11:30', 'reprogramación del mismo identificador');
  console.log('Coordinación y trabajador · primera visita del mismo meliponario, elegibilidad, programación y reprogramación web.');
  await entrar(4, 'campo/asignaciones-tecnicas');
  await hasta(() => texto('Para capturar o corregir una ficha, usa la aplicación de campo'), 'límite de captura técnica en la web');
  assert(!await texto('Enviar ficha'));
  console.log('Campo · coordinador y segundo trabajador sin decisión, devolución confirmada por el revisor y captura técnica delegada a la aplicación de campo.');
  const prepararBaja = async motivo => {
    await entrar(5, 'mi-meliponario/' + registroRevision.id);
    await pulsar(pasoRegistro('Revisión'));
    await pulsar('[...document.querySelectorAll("summary")].find(s => s.textContent==="Solicitar la baja de este meliponario")');
    await escribir('textarea[aria-describedby="longitud-motivo-baja"]', motivo);
  };
  await prepararBaja('Breve');
  assert(await evalua(boton('Solicitar baja') + '.disabled'));
  const motivoBajaOriginal = 'Motivo original fabricado de baja del titular.';
  await escribir('textarea[aria-describedby="longitud-motivo-baja"]', motivoBajaOriginal);
  dialogoAceptar = false;
  await pulsar(boton('Solicitar baja'));
  assert.equal(intentosBajaCliente, 0);
  dialogoAceptar = true;
  await pulsar(boton('Solicitar baja'));
  await hasta(() => texto('No se pudo confirmar la solicitud.'), 'alta de baja con resultado incierto');
  assert.equal(intentosBajaCliente, 1);
  assert(!await evalua('Boolean(' + boton('Solicitar baja') + ')'));
  await prepararBaja(motivoBajaOriginal);
  await pulsar(boton('Solicitar baja'));
  await hasta(() => texto('Ya existe una solicitud pendiente para este meliponario.'), 'restricción de solicitud pendiente duplicada');
  assert.equal(bajas.filter(fila => fila.meliponario_id === registroRevision.id).length, 1);
  await entrar(1, 'administracion/bajas');
  await hasta(() => texto(motivoBajaOriginal), 'administración recibe la solicitud del mismo meliponario');
  assert.equal(bajas.at(-1).meliponario_id, primeraVisita.meliponario_id);
  console.log('C07/F14 · solicitud del mismo titular, validación, cancelación, respuesta incierta, pendiente único y motivo releído en administración.');
  await entrar(1, 'administracion/usuarios/crear');
  const cuentaCampo = campo => `.admin-account-dialog [name="${campo}"]`;
  await escribir(cuentaCampo('nombre'), 'Cuenta administrativa fabricada');
  await escribir(cuentaCampo('apellidos'), 'Prueba');
  await escribir(cuentaCampo('email'), 'alta@ejemplo.invalid');
  await seleccionar(cuentaCampo('roleId'), '5');
  for (const indice of [0, 1]) await pulsar(`document.querySelectorAll(".admin-account-declaration input")[${indice}]`);
  await pulsar(boton('Revisar nueva cuenta'));
  await pulsar(boton('Volver'));
  assert(!cambiosCuentas.includes('create'));
  await pulsar(boton('Revisar nueva cuenta'));
  await pulsar(boton('Confirmar creación'));
  await hasta(() => texto('Cuenta creada'), 'creación y enlace de configuración');
  await pulsar(boton('Terminar y cerrar'));
  await entrar(1, 'administracion/usuarios');
  const buscarUsuario = 'main input[type="search"]';
  const detalleUsuario = async () => {
    await escribir(buscarUsuario, 'administrativa fabricada');
    await pulsar(boton('Ver detalles'));
  };
  await detalleUsuario();
  await pulsar(boton('Editar datos y acceso'));
  await escribir(cuentaCampo('apellidos'), 'Datos confirmados');
  await pulsar(boton('Guardar datos'));
  await pulsar(boton('Confirmar cambio'));
  await hasta(() => texto('Datos confirmados'), 'nombre administrativo persistido');
  await detalleUsuario();
  await pulsar(boton('Editar datos y acceso'));
  await pulsar(boton('Correo'));
  assert.equal(await evalua(selector(cuentaCampo('email')) + '.value'), 'alta@ejemplo.invalid');
  await escribir(cuentaCampo('email'), 'actualizado@ejemplo.invalid');
  await pulsar(selector('.admin-account-declaration input'));
  await pulsar(boton('Cambiar correo'));
  falloCuentas = true;
  await pulsar(boton('Confirmar cambio'));
  await hasta(() => texto('Consulta el estado de la cuenta en la lista antes de repetir la operación.'), 'relectura por respuesta incierta de cuentas');
  assert(await evalua(boton('Cambiar correo') + '.disabled'));
  assert.equal(cambiosCuentas.filter(accion => accion === 'email').length, 1);
  falloCuentas = false;
  await tecla('Escape');
  await entrar(1, 'administracion/usuarios');
  await detalleUsuario();
  await pulsar(boton('Editar datos y acceso'));
  await pulsar(boton('Correo'));
  assert.equal(await evalua(selector(cuentaCampo('email')) + '.value'), 'actualizado@ejemplo.invalid');
  await pulsar(boton('Contraseña'));
  await pulsar(boton('Generar enlace de recuperación'));
  await pulsar(boton('Confirmar recuperación'));
  await hasta(() => texto('Enlace de recuperación generado'), 'recuperación valida el enlace de la función');
  await pulsar(boton('Terminar y cerrar'));
  await detalleUsuario();
  await seleccionar('dialog[open] select', '3');
  await pulsar(boton('Cambiar rol'));
  await pulsar(boton('Confirmar cambio'));
  await hasta(() => directorio.find(fila => fila.id === id(395))?.rol_id === 3, 'cambio de rol persistido');
  await detalleUsuario();
  await pulsar(boton('Desactivar usuario'));
  await pulsar(boton('Cancelar'));
  assert(directorio.find(fila => fila.id === id(395)).activo);
  await detalleUsuario();
  await pulsar(boton('Desactivar usuario'));
  await pulsar(boton('Confirmar cambio'));
  await hasta(() => directorio.find(fila => fila.id === id(395))?.activo === false, 'estado administrativo persistido');
  await entrar(1, 'administracion/usuarios');
  await detalleUsuario();
  await hasta(() => evalua('Boolean(' + boton('Activar usuario') + ')'), 'relectura de cuenta desactivada');
  await tecla('Escape');
  directorio.push({ ...perfilesPrueba.get(id(1)), id: id(1), rol_id: 1, activo: true, nombre: 'Cuenta propia fabricada', apellidos: 'Prueba' });
  await entrar(1, 'administracion/usuarios');
  await escribir(buscarUsuario, 'Cuenta propia fabricada');
  await hasta(() => texto('Cuenta propia fabricada'), 'fila de cuenta propia');
  await pulsar(boton('Ver detalles'));
  assert(await evalua(boton('Desactivar usuario') + '.disabled && ' + boton('Cambiar rol') + '.disabled'));
  await pulsar(boton('Editar datos y acceso'));
  await hasta(() => evalua('Boolean(' + selector(cuentaCampo('nombre')) + ')'), 'detalle propio consultado');
  assert(await evalua(boton('Correo') + '.disabled && ' + boton('Contraseña') + '.disabled'));
  console.log('A03/A14 · alta, edición, correo, recuperación, rol, estado, cancelación y respuesta incierta con relectura local.');
  const observacionLarga = 'Las observaciones originales describen el cambio realizado y documentan su motivo con datos fabricados. '.repeat(7) + 'Final del comentario fabricado.';
  auditoriaPrueba = Array.from({ length: 56 }, (_, i) => eventoAuditoria({
    id: 900 - i, ocurrido_en: hoy + 'T12:30:00-06:00', actor_id: i < 53 ? id(395) : id(1),
    actor_nombre: i < 53 ? 'Cuenta de auditoría fabricada' : 'Segundo actor de auditoría',
    descripcion: i === 0 ? observacionLarga : 'Evento fabricado ' + (900 - i),
    ...(i === 0 ? { cambios_legibles: [{ campo: 'comentario', etiqueta: 'Comentario', anterior: 'Comentario anterior', nuevo: observacionLarga }] } : {}),
  }));
  await entrar(1, 'reportes/administracion');
  await hasta(() => texto('50 eventos en esta página'), 'primera página de auditoría');
  await pulsar(boton('Siguiente'));
  await hasta(async () => await texto('6 eventos en esta página') && await texto('Segundo actor de auditoría'), 'cursor y segundo actor');
  const filtroAuditoria = valor => `.audit-panel select:has(option[value="${valor}"])`;
  for (const valor of [id(395), 'perfiles', 'rol_cambiado']) await seleccionar(filtroAuditoria(valor), valor);
  await pulsar(boton('Consultar historial'));
  await hasta(() => texto('50 eventos en esta página'), 'filtros combinados de auditoría');
  await pulsar(selector('[aria-label="Ver cambios del evento 900"]'));
  await hasta(() => texto('Final del comentario fabricado.'), 'detalle de cambios con comentario íntegro');
  await captura('verificacion-auditoria-detalle');
  await descargas();
  await hasta(() => texto('53 eventos incluidos'), 'exportación contiene todas las coincidencias filtradas');
  auditoriaPrueba = null;
  console.log('A13 · 56 eventos paginados, dos actores, vista de cambios extensa y 53 coincidencias exportadas con filtros.');
  filtroPublicoPrueba = true;
  publicosVisibles = [publicos[2], { ...publicos[3], localidad: 'Xocén', ofrece_visitas: true },
    { ...publicos[4], municipio: 'Tecoh', localidad: 'Tekit', ofrece_visitas: true, ofrece_venta_miel: false }];
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await entrar(0, 'mapa');
  const tarjetasPublicas = cantidad => hasta(() => evalua(`document.querySelectorAll(".km-home-card").length===${cantidad}`), 'resultados públicos ' + cantidad);
  await tarjetasPublicas(3);
  await seleccionar('[aria-label="Municipio"]', 'Valladolid');
  await tarjetasPublicas(2);
  await seleccionar('[aria-label="Localidad"]', 'Popolá');
  await tarjetasPublicas(1);
  await pulsar(boton('Más filtros'));
  await seleccionar('[aria-label="Especie"]', 'Xunáan kab');
  await pulsar('[...document.querySelectorAll(".km-extra-filters label")].find(x=>x.textContent.includes("Con productos")).querySelector("input")');
  await pulsar(boton('Miel'));
  await tarjetasPublicas(1);
  await escribir('.km-home-controls input[type=search]', 'inexistente');
  await tarjetasPublicas(0);
  await hasta(() => texto('0 en el área'), 'conteo geográfico vacío con filtros combinados');
  await pulsar(selector('.km-home-controls .km-filters button.km-button--quiet'));
  await tarjetasPublicas(3);
  await pulsar(boton('Ambos'));
  await tarjetasPublicas(1);
  assert(await texto(publicos[3].nombre));
  await pulsar(boton('Visitas'));
  await tarjetasPublicas(1);
  assert(await texto(publicos[4].nombre));
  await pulsar(boton('Visitas'));
  await tarjetasPublicas(3);
  const grupoVisible = selector('.kaab-cluster');
  await pulsar(grupoVisible);
  if (!await evalua('Boolean(document.querySelector(".kaab-marker-options button"))')) await pulsar(grupoVisible);
  await hasta(() => evalua('Boolean(document.querySelector(".kaab-marker-options button"))'), 'lista de fichas de un grupo de marcadores');
  await evalua('document.querySelector(".kaab-marker-options button").focus()');
  await tecla('Enter');
  await hasta(() => evalua('location.hash.startsWith("#meliponario/")'), 'marcador agrupado abre la ficha seleccionada con teclado');
  await ruta('meliponario/' + publicos[2].id);
  await hasta(() => texto('3 fotografías públicas'), 'tres fotografías públicas');
  const abrirFotoPublica = selector('[aria-label="Ampliar fotografía pública"]');
  await pulsar(abrirFotoPublica);
  await hasta(() => evalua('document.activeElement.textContent==="Cerrar fotografía"'), 'foco inicial de galería');
  await tecla('Tab');
  await hasta(() => evalua('document.activeElement.textContent==="Fotografía siguiente"'), 'Tab dentro del diálogo');
  await tecla('Enter');
  await hasta(() => texto('2 de 3 · Vista pública 2'), 'navegación de la imagen con teclado');
  await captura('verificacion-galeria-publica');
  await tecla('Escape');
  await hasta(() => evalua('document.activeElement.getAttribute("aria-label")==="Ampliar fotografía pública"'), 'Escape devuelve el foco a la imagen');
  await pulsar(selector('[aria-label="Ver fotografía 1"]'));
  galeriaPublicaModo = 'vencida';
  await pulsar(boton('Actualizar fotografías'));
  await hasta(() => texto('2 fotografías públicas'), 'enlace vencido no elimina otras fotografías');
  galeriaPublicaModo = 'ausente';
  await pulsar(boton('Actualizar fotografías'));
  await hasta(async () => await texto('2 fotografías públicas') && await texto('Algunas fotografías no están disponibles'), 'una reserva sin archivo');
  galeriaPublicaModo = 'conexion';
  await pulsar(boton('Actualizar fotografías'));
  await hasta(() => texto('No se pudieron cargar las fotografías públicas'), 'fallo de servicio de galería');
  galeriaPublicaModo = 'normal';
  await pulsar(boton('Actualizar fotografías'));
  await hasta(() => texto('3 fotografías públicas'), 'recuperación incluso con las mismas URL firmadas');
  filtroPublicoPrueba = false;
  publicosVisibles = publicos;
  console.log('V03/V06 · filtros geográficos, especie y oferta, grupo con teclado, galería multimagen, foco, 404, vencimiento y reintento.');

  investigacionPrueba = { duracion: 1800000, filas: Array.from({ length: 251 }, (_, i) => registroInventario(i + 1, {
    nombre: 'Inventario fabricado ' + String(i + 1).padStart(3, '0'),
    ...(i > 20 ? { municipioId: id(880), municipio: 'Tecoh', localidadId: id(881), localidad: 'Tekit' } : {}),
    ...(i === 1 ? { latitud: null, longitud: null, visibilidad: 'privado' } : {}),
  })) };
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await entrar(2, 'investigacion');
  await hasta(() => texto('251 meliponarios encontrados'), 'instantánea paginada completa');
  assert.deepEqual(offsetsInvestigacion.slice(0, 2), [0, 250]);
  const opcionInvestigacion = valor => '.research-filter select:has(option[value="' + valor + '"])';
  const ejemplo = investigacionPrueba.filas[0];
  await seleccionar(opcionInvestigacion(ejemplo.municipioId), ejemplo.municipioId);
  await seleccionar(opcionInvestigacion(ejemplo.inventario[0].especieId), ejemplo.inventario[0].especieId);
  await seleccionar(opcionInvestigacion('activo'), 'activo');
  await hasta(async () => await texto('21 meliponarios encontrados') && await texto('20 puntos · 1 registros sin ubicación'), 'filtros coinciden con mapa y resumen');
  assert(await evalua('document.querySelectorAll(".research-chart-card").length > 0'));
  await captura('verificacion-investigacion-mapa');
  await ruta('reportes/investigacion');
  await hasta(() => texto('251 meliponarios encontrados'), 'tabla en la misma sesión');
  await seleccionar(opcionInvestigacion(ejemplo.municipioId), ejemplo.municipioId);
  await seleccionar(opcionInvestigacion(ejemplo.inventario[0].especieId), ejemplo.inventario[0].especieId);
  await seleccionar(opcionInvestigacion('activo'), 'activo');
  await hasta(() => texto('Página 1 de 3'), 'paginación de tabla filtrada');
  await pulsar(selector('[aria-label="Seleccionar Inventario fabricado 001"]'));
  await pulsar(boton('Siguiente'));
  await hasta(() => texto('Página 2 de 3'), 'segunda página de la tabla filtrada');
  await pulsar(selector('[aria-label="Seleccionar Inventario fabricado 011"]'));
  await pulsar(boton('Generar reporte de 2'));
  await hasta(() => texto('2 meliponarios'), 'la vista previa mantiene la selección entre páginas');
  await descargas();
  await tecla('Escape');
  await escribir('.research-search input', 'sin coincidencias');
  await hasta(() => texto('No encontramos meliponarios con estos filtros.'), 'resultado vacío');
  assert(await evalua(boton('Generar reporte') + '.disabled'));
  investigacionPrueba.duracion = 1600;
  await pulsar(boton('Actualizar inventario'));
  await hasta(() => texto('Este corte de consulta expiró'), 'caduca la vista previa de inventario');
  investigacionPrueba.duracion = 1800000;
  await pulsar(boton('Actualizar inventario'));
  await hasta(() => texto('No encontramos meliponarios con estos filtros.'), 'renovación mantiene filtros vigentes');
  assert(!await texto('Este corte de consulta expiró'));
  investigacionPrueba = null;
  console.log('I05 · 251 registros en dos páginas de servicio, mapa y gráficas, tres páginas filtradas, selección entre páginas, dos formatos y renovación.');

  const campoPerfil = '.profile-data-card input[autocomplete="given-name"]';
  const fotoPerfil = '.profile-photo-avatar img';
  const otroArchivo = join(temporal, 'avatar-alterno-prueba.png');
  writeFileSync(otroArchivo, readFileSync(new URL('../public/images/meliponarios/sendero.png', import.meta.url)));
  async function elegirAvatar(archivo) {
    const { root } = await cdp('DOM.getDocument');
    const { nodeId } = await cdp('DOM.querySelector', { nodeId: root.nodeId, selector: '.profile-file-label input' });
    await cdp('DOM.setFileInputFiles', { nodeId, files: [archivo] });
    await hasta(() => texto('Lista para guardar.'), 'vista previa de avatar');
  }
  for (const rol of [1, 2, 3, 4, 5]) {
    await entrar(rol, 'perfil');
    await escribir(campoPerfil, 'Edición no guardada');
    dialogoAceptar = false;
    await pulsar(boton('Volver a consultar'));
    await hasta(() => texto('Tienes datos sin guardar.'), 'cancelar descarte conserva el borrador');
    dialogoAceptar = true;
    await pulsar(boton('Volver a consultar'));
    await hasta(() => evalua(selector(campoPerfil) + '?.value==="Cuenta"'), 'descartar recupera el nombre persistido');
    await escribir(campoPerfil, 'Perfil de prueba');
    await pulsar(boton('Guardar datos'));
    await hasta(() => texto('Tus datos personales se guardaron.'), 'guardado de perfil');
    await elegirAvatar(fotoEspecie);
    await pulsar(boton('Cancelar selección'));
    assert(!await evalua('Boolean(document.querySelector(".profile-photo-selected"))'));
    await elegirAvatar(fotoEspecie);
    await pulsar(boton('Guardar fotografía'));
    await hasta(() => evalua(selector(fotoPerfil) + '?.naturalWidth>0'), 'avatar circular disponible');
    assert(await evalua('parseFloat(getComputedStyle(document.querySelector(".profile-photo-avatar")).borderRadius)>0'));
    const anteriorAvatar = await evalua(selector(fotoPerfil) + '.src');
    await elegirAvatar(otroArchivo);
    await pulsar(boton('Guardar fotografía'));
    await hasta(() => evalua(selector(fotoPerfil) + '?.naturalWidth>0 && ' + selector(fotoPerfil) + '.src!==' + JSON.stringify(anteriorAvatar)), 'reemplazo en la misma ruta');
    await entrar(rol, 'perfil');
    await hasta(() => evalua(selector(fotoPerfil) + '?.naturalWidth>0'), 'avatar persiste al volver a cargar');
    assert.equal(await evalua(selector(campoPerfil) + '.value'), 'Perfil de prueba');
    await pulsar(boton('Quitar fotografía'));
    await hasta(() => texto('La fotografía se quitó de tu perfil.'), 'desvinculación confirmada');
    assert(!await evalua('Boolean(document.querySelector(".profile-photo-avatar img"))'));
  }
  await elegirAvatar(fotoEspecie);
  await pulsar(boton('Guardar fotografía'));
  await hasta(() => evalua(selector(fotoPerfil) + '?.naturalWidth>0'), 'avatar de Cliente A visible');
  await pulsar(selector('[aria-label="Opciones de cuenta"]'));
  await pulsar(boton('Cerrar sesión'));
  await hasta(() => texto('Inicia sesión'), 'cierre desde un perfil con imagen');
  await entrar(5, 'perfil', false, { alterna: true });
  await hasta(() => evalua(selector(campoPerfil) + '?.value==="Cuenta"'), 'se muestran solo datos de Cliente B');
  assert(!await evalua('Boolean(document.querySelector(".profile-photo-avatar img"))'));
  tokensRevocados = true;
  await entrar(5, 'perfil', false, { bloqueada: true });
  assert(!await evalua('Boolean(' + selector(campoPerfil) + ')'));
  tokensRevocados = false;
  await pulsar(boton('Volver a comprobar sesión'));
  await hasta(() => evalua(selector(campoPerfil) + '?.value==="Perfil de prueba"'), 'reintento de sesión recupera el actor esperado');
  falloPerfil = true;
  const antesDeGuardarPerfil = escriturasPerfil;
  await escribir(campoPerfil, 'Guardado con respuesta incierta');
  await pulsar(boton('Guardar datos'));
  await hasta(() => texto('No se pudo confirmar el guardado.'), 'fallo de respuesta posterior a la escritura de perfil');
  assert(await evalua(boton('Guardar datos') + '.disabled'));
  assert.equal(escriturasPerfil, antesDeGuardarPerfil + 1);
  falloPerfil = false;
  await pulsar(boton('Volver a consultar'));
  await hasta(() => evalua(selector(campoPerfil) + '?.value==="Guardado con respuesta incierta" && !' + selector(campoPerfil) + '.matches(":disabled")'), 'relectura confirma el dato y permite volver a editar');
  assert.equal(escriturasPerfil, antesDeGuardarPerfil + 1);
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  await evalua('void (document.documentElement.style.fontSize="200%")');
  assert(await evalua('document.documentElement.scrollWidth===document.documentElement.clientWidth'));
  await captura('verificacion-perfil-200');
  console.log('A15/I07/K10/T12/C09 · cinco perfiles editados, descarte y alta/reemplazo/retirada de foto. Cambio A→B limpio y revocación simulada con reintento.');
  assert.deepEqual(fallosRuta, []);
  console.log('Capturas y descargas simuladas en ' + temporal);
} finally {
  socket?.close(); chrome.kill(); await servidor.close();
  limpiarDescargasManual();
}

