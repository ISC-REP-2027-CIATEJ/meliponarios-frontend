export const REPORTES_POR_ROL = Object.freeze({ 1: 'administracion', 2: 'investigacion', 3: 'coordinador', 4: 'trabajador' });
export const rolRutaReportes = ruta => Number(Object.keys(REPORTES_POR_ROL).find(rol => 'reportes/' + REPORTES_POR_ROL[rol] === ruta)) || null;
export const esRutaReportes = ruta => ruta === 'reportes' || rolRutaReportes(ruta) !== null;
export const rutaReportes = usuario => REPORTES_POR_ROL[Number(usuario?.roleId)] ? 'reportes/' + REPORTES_POR_ROL[Number(usuario.roleId)] : null;
export const puedeAbrirReportes = (usuario, ruta) => Boolean(rutaReportes(usuario)) && (ruta === 'reportes' || rolRutaReportes(ruta) === Number(usuario.roleId));
