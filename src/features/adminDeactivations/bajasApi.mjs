import { validId } from '../territory/territoryApi.mjs';
import { estadosOperativos } from '../ownerMeliponarios/estadoOperativo.mjs';

function bloqueo(mensaje, codigo) {
  return Object.assign(new Error(mensaje), { code: codigo, sinEscritura: true });
}

export function campoRetiroIncompatible(data) {
  if(data.version_contrato!==2) return 'version_contrato';
  if(!validId(data.meliponario_id)) return 'meliponario_id';
  if(!Object.hasOwn(estadosOperativos,data.estado_operativo)) return 'estado_operativo';
  if(typeof data.publicacion_bloqueada!=='boolean') return 'publicacion_bloqueada';
  if(!['publico','privado'].includes(data.visibilidad)) return 'visibilidad';
  if(!['pendiente','aprobada','rechazada'].includes(data.estado_solicitud)) return 'estado_solicitud';
  if(data.estado_solicitud==='pendiente' ? data.comentario_resolucion!==null : typeof data.comentario_resolucion!=='string') return 'comentario_resolucion';
  return null;
}

export function crearBajasApi(cliente) {
  const enCurso = new Set();
  async function identidad(usuario) {
    if(!validId(usuario))throw bloqueo('Inicia sesión con la cuenta administradora.', 'SESION');
    const sesion=await cliente.auth.getUser();
    if(sesion.error || sesion.data?.user?.id!==usuario)throw bloqueo('No se pudo confirmar tu sesión. Actualiza o vuelve a iniciar sesión.', 'SESION');
  }
  async function autorizar(usuario) {
    await identidad(usuario);
    const {data,error}=await cliente.from('perfiles').select('id,rol_id,activo').eq('id',usuario).maybeSingle();
    if(error && error.code!=='42501')throw bloqueo('No se pudo comprobar el acceso de tu cuenta. Actualiza la bandeja.', 'CONSULTA');
    if(error || data?.id!==usuario || data.activo!==true || Number(data.rol_id)!==1)
      throw bloqueo('Se requiere una cuenta activa de administrador general con sesión verificada.', 'PERMISOS');
  }
  async function leerRetiro(solicitud) {
    let respuesta;
    try { respuesta=await cliente.rpc('admin_estado_retiro_baja',{p_solicitud_id:solicitud}).maybeSingle(); }
    catch { throw bloqueo('No se pudo conectar para comprobar el retiro. Intenta actualizar.', 'CONEXION'); }
    const {data,error,status}=respuesta;
    if(error) {
      if(['PGRST202','42883'].includes(error.code))
        throw bloqueo('Falta la función de retiro público en el servidor. La aprobación requiere desplegar la actualización de bajas.', 'FUNCION_AUSENTE');
      if(['42501','PGRST301','PGRST303'].includes(error.code))
        throw bloqueo('El servidor no autorizó la consulta de retiro. Comprueba tus permisos y la verificación de la sesión.', 'PERMISOS');
      if(status===0 || status>=500)
        throw bloqueo('No se pudo conectar para comprobar el retiro. Intenta actualizar.', 'CONEXION');
      throw bloqueo('El servidor no pudo consultar el retiro de esta solicitud. Actualiza la bandeja.', 'CONSULTA');
    }
    if(!data) throw bloqueo('La solicitud ya no está disponible. Actualiza la bandeja.', 'SOLICITUD_AUSENTE');
    const campo=campoRetiroIncompatible(data);
    if(campo) {
      // Solo se informa el nombre del campo; no se muestran valores del registro.
      throw Object.assign(bloqueo('La respuesta de retiro es incompatible con esta versión de KaabMap (campo '+campo+
        '). La aprobación requiere revisar el contrato o los datos de esta solicitud con backend.', 'CONTRATO'), {campo});
    }
    return {registro:data.meliponario_id,estado:data.estado_operativo,privado:data.visibilidad==='privado',
      bloqueado:data.publicacion_bloqueada,solicitud:data.estado_solicitud,comentario:data.comentario_resolucion};
  }
  return {
    async estadoRetiro(usuario,solicitud) {
      if(!validId(solicitud))throw new Error('Vuelve a seleccionar la solicitud.');
      await autorizar(usuario);
      const retiro=await leerRetiro(solicitud);
      await identidad(usuario);
      return retiro;
    },
    async resolver(usuario,solicitud,decision,comentario,registro) {
      const nota=comentario.trim();
      if(!validId(solicitud)||!['aprobar','rechazar'].includes(decision)||Array.from(nota).length<10||Array.from(nota).length>1000){
        throw new Error('Selecciona una decisión y escribe un comentario de 10 a 1000 caracteres.');
      }
      if(enCurso.has(solicitud))throw bloqueo('Ya se está resolviendo esta solicitud.', 'EN_CURSO');
      enCurso.add(solicitud);
      try {
        await autorizar(usuario);
        if(decision==='aprobar') {
          const retiro=await leerRetiro(solicitud);
          if(registro && retiro.registro!==registro)throw bloqueo('La solicitud corresponde a otro registro. Actualiza la bandeja.', 'CONTRATO');
          if(retiro.solicitud!=='pendiente')throw new Error('La solicitud ya fue resuelta. Comprueba su resolución.');
        }
        await identidad(usuario);
        const sesion=await cliente.auth.getSession();
        const actual=sesion.data?.session;
        if(sesion.error || actual?.user?.id!==usuario || !actual.access_token)
          throw bloqueo('La sesión cambió. Vuelve a iniciar sesión.', 'SESION');
        let respuesta;
        try {
          respuesta=await cliente.rpc('admin_resolver_desactivacion_meliponario',{
            p_solicitud_id:solicitud,p_decision:decision,p_comentario:nota,
          }).setHeader('Authorization','Bearer '+actual.access_token).retry(false);
        } catch { throw Object.assign(new Error('No se confirmó la resolución. Comprueba la solicitud antes de reintentar.'), {incierto:true}); }
        if(respuesta.error||respuesta.data!==solicitud) {
          throw Object.assign(new Error(respuesta.error?.code==='42501'?'Tu cuenta ya no tiene permiso para resolver esta solicitud.'
            :respuesta.error?.code==='22023'?'La solicitud pudo cambiar o ya fue resuelta. Comprueba su resolución.'
              :'No se confirmó la resolución. Comprueba la solicitud antes de reintentar.'),{incierto:true});
        }
        try { await identidad(usuario); }
        catch { throw Object.assign(new Error('La sesión cambió durante la resolución. Consulta la bandeja con tu sesión actual.'), {incierto:true}); }
        return solicitud;
      } finally { enCurso.delete(solicitud); }
    },
    async pendientes(usuario) {
      await autorizar(usuario);
      const solicitudes=[];
      const vistos=new Set();
      for(;;){
        const {data,error}=await cliente.rpc('admin_bandeja_desactivaciones_meliponario')
          .order('fecha_solicitud',{ascending:false}).order('solicitud_id').range(solicitudes.length,solicitudes.length+99);
        if(error)throw new Error(['PGRST202','42883'].includes(error.code)
          ? 'Las solicitudes de baja no están disponibles en este momento.'
          : 'No se pudieron consultar las solicitudes de baja. Actualiza para volver a intentarlo.');
        if(!Array.isArray(data))throw new Error('La respuesta de solicitudes está incompleta.');
        if(!data.length){await identidad(usuario);return solicitudes;}
        for(const fila of data){
          if(!validId(fila.solicitud_id)||!validId(fila.meliponario_id)||vistos.has(fila.solicitud_id)||
              typeof fila.nombre_meliponario!=='string'||typeof fila.motivo!=='string'||!Number.isFinite(Date.parse(fila.fecha_solicitud))){
            throw new Error('La respuesta de solicitudes está incompleta. Actualiza antes de continuar.');
          }
          vistos.add(fila.solicitud_id);
          solicitudes.push({id:fila.solicitud_id,registro:fila.meliponario_id,nombre:fila.nombre_meliponario,
            cliente:[fila.cliente_nombre,fila.cliente_apellidos].filter(Boolean).join(' ')||'Nombre no disponible',
            motivo:fila.motivo,fecha:fila.fecha_solicitud});
        }
      }
    },
  };
}
