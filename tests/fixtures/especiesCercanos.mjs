// EJEMPLO_LOCAL_ESPECIES_CERCANOS_20261203. Solo pruebas y demostración independiente.
export const idLocal = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
export const adminLocal = idLocal(1);
const fecha = '2026-12-03T12:00:00Z';
export function especiesLocales() {
  return [['Melipona beecheii', 'Xunáan kaab', true], ['Frieseomelitta nigra', 'Sak xiik', true], ['Especie de ejemplo local', null, false]]
    .map(([nombre_cientifico, nombre_comun, activo], i) => ({ id: idLocal(20 + i), nombre_cientifico, nombre_comun, activo,
      fecha_creacion: fecha, fecha_actualizacion: fecha }));
}
export function meliponarioCercanoLocal(n = 1) {
  return { id: idLocal(100 + n), nombre: 'Meliponario local ' + n, descripcion: 'Datos ficticios de la demostración local.',
    municipio: 'Mérida', localidad: 'Localidad de ejemplo', latitud: 20.99 + n / 10000, longitud: -89.61,
    nombre_contacto: 'Contacto de ejemplo local', telefono_contacto: null, categoria_marcador: null,
    ofrece_venta_miel: n % 2 === 1, ofrece_visitas: n % 3 === 0, informacion_tecnica_verificada: true,
    estado_operativo: 'activo', distancia_km: n };
}
export function crearEntornoLocal() {
  const llamadas = [], estado = { actor: adminLocal, rol: 1, activo: true, aal: 'aal2', pageSize: 100,
    especies: especiesLocales(), cercanos: Array.from({ length: 8 }, (_, i) => meliponarioCercanoLocal(i + 1)), resolver: null, perfilConsultado: null };
  let siguienteId = 30;
  function query(nombre, args) {
    const filtros = {}; let mayor = null, limite = 100, signal, unica = false;
    const headers = {};
    let reintentar;
    const q = {
      select() { return q; }, eq(k, value) { filtros[k] = value; return q; }, gt(k, value) { mayor = [k, value]; return q; },
      order() { return q; }, limit(value) { limite = value; return q; }, abortSignal(value) { signal = value; return q; },
      maybeSingle() { unica = true; return q; },
      setHeader(k, value) { headers[k] = value; return q; },
      retry(value) { reintentar = value; return q; },
      async then(resolve, reject) {
        try {
          if (signal?.aborted) throw Object.assign(new Error('Cancelado'), { name: 'AbortError' });
          llamadas.push({ nombre, args, filtros: { ...filtros }, headers, reintentar });
          if (estado.resolver) { const respuesta = await estado.resolver(nombre, args, { filtros }); if (respuesta !== undefined) return resolve(respuesta); }
          if (nombre === 'perfiles') {
            if (estado.perfilConsultado) estado.perfilConsultado();
            return resolve({ data: { id: estado.actor, rol_id: estado.rol, activo: estado.activo }, error: null });
          }
          if (nombre === 'admin_listar_especies') {
            let rows = estado.especies.filter(row => Object.entries(filtros).every(([k, value]) => row[k] === value));
            if (mayor) rows = rows.filter(row => row[mayor[0]] > mayor[1]);
            rows = rows.toSorted((a, b) => a.id.localeCompare(b.id)).slice(0, Math.min(limite, estado.pageSize));
            return resolve({ data: unica ? structuredClone(rows[0] || null) : structuredClone(rows), error: null });
          }
          if (nombre === 'admin_crear_especie') {
            const row = { id: idLocal(siguienteId++), nombre_cientifico: args.p_nombre_cientifico, nombre_comun: args.p_nombre_comun,
              activo: true, fecha_creacion: fecha, fecha_actualizacion: fecha };
            estado.especies.push(row); return resolve({ data: row.id, error: null });
          }
          if (nombre === 'admin_actualizar_especie' || nombre === 'admin_cambiar_estado_especie') {
            const row = estado.especies.find(s => s.id === args.p_especie_id);
            if (!row) return resolve({ error: { code: 'P0002' } });
            if (nombre === 'admin_actualizar_especie') { row.nombre_cientifico = args.p_nombre_cientifico; row.nombre_comun = args.p_nombre_comun; }
            else row.activo = args.p_activo;
            row.fecha_actualizacion = '2026-12-03T13:00:00Z'; return resolve({ data: null, error: null });
          }
          if (nombre === 'listar_meliponarios_cercanos') {
            return resolve({ data: structuredClone(estado.cercanos.filter(row => row.distancia_km <= args.p_radio_km)
              .slice(args.p_offset, args.p_offset + args.p_limite)), error: null });
          }
          throw new Error('Operación no simulada: ' + nombre);
        } catch (error) { return reject(error); }
      },
    };
    return q;
  }
  return { estado, llamadas, cliente: {
    auth: { async getUser() { return { data: { user: { id: estado.actor } }, error: null }; },
      async getSession() { return { data: { session: { user: { id: estado.actor }, access_token: 'sesion-fabricada' } } }; },
      mfa: { async getAuthenticatorAssuranceLevel() { return { data: { currentLevel: estado.aal, nextLevel: 'aal2' }, error: null }; } } },
    from(tabla) { if (tabla !== 'perfiles') throw new Error('La demostración no modifica tablas.'); return query('perfiles', {}); },
    rpc: query,
  } };
}
