import test from 'node:test';
import assert from 'node:assert/strict';
import { crearBajasApi } from '../src/features/adminDeactivations/deactivationsApi.mjs';
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
function preparar() {
  const f={rol:1,activo:true,usuario:id(1),lecturas:0,escrituras:[],fallo:null,filas:[],version:2,
    retiroError:null,estado:'pendiente',sesion:id(1),despues:null,jsonb:false,jsonbExtra:{},resolucionExtra:{}};
  const api=crearBajasApi({
    auth:{getUser:async()=>({data:{user:{id:f.usuario}}}),
      getSession:async()=>({data:{session:{user:{id:f.sesion},access_token:'token-de-prueba'}}})},
    from:()=>({select(){return this;},eq(){return this;},maybeSingle:async()=>({data:{id:id(1),rol_id:f.rol,activo:f.activo}})}),
    rpc(nombre,args){
      if(nombre==='admin_estado_retiro_baja')return {maybeSingle:async()=>f.retiroError
        ? f.retiroError
        :f.jsonb?{data:{solicitud_id:args.p_solicitud_id,meliponario_id:id(3),nombre_meliponario:'Unidad',estado_solicitud:f.estado,
          fecha_solicitud:'2026-12-07T21:21:00Z',fecha_resolucion:null,comentario_resolucion:f.estado==='pendiente'?null:'Comentario guardado',
          estado_operativo:'activo',visibilidad:'publico',publicacion_bloqueada:false,publico:true,visitas_activas:0,
          reservas_evidencia_pendientes:0,retiro_verificado:false,...f.jsonbExtra}}
        :{data:{meliponario_id:id(3),version_contrato:f.version,estado_operativo:'inactivo',visibilidad:'privado',
          publicacion_bloqueada:true,estado_solicitud:f.estado,comentario_resolucion:f.estado==='pendiente'?null:'Comentario guardado'}}};

      if(nombre==='admin_resolver_desactivacion_meliponario'){
        return {
          setHeader(nombre,valor){assert.equal(nombre,'Authorization');assert.equal(valor,'Bearer token-de-prueba');return this;},
          async retry(activo){
            assert.equal(activo,false);
            f.escrituras.push(args);
            if(f.fallo==='red')throw Error('Sin conexión');
            f.despues?.();
            if(f.fallo)return {error:{code:f.fallo}};
            if(!f.jsonb)return {data:args.p_solicitud_id};
            const aprobada=args.p_decision==='aprobar';
            return {data:{solicitud_id:args.p_solicitud_id,estado:aprobada?'aprobada':'rechazada',fecha_resolucion:'2026-12-07T22:00:00Z',
              meliponario_id:id(3),estado_operativo:aprobada?'fuera_de_operacion':'activo',visibilidad:aprobada?'privado':'publico',
              publicacion_bloqueada:aprobada,publico:!aprobada,visitas_canceladas:0,reservas_evidencia_eliminadas:0,...f.resolucionExtra}};
          },
        };
      }
      assert.equal(nombre,'admin_bandeja_desactivaciones_meliponario');
      return {order(){return this;},range(offset){f.lecturas++;return Promise.resolve({data:offset?[]:f.filas});}};
    },
  });
  return {f,api};
}
test('la bandeja consume sus campos documentados sin trasladar datos privados de cuenta',async()=>{
  const {f,api}=preparar();
  f.filas=[{solicitud_id:id(2),meliponario_id:id(3),nombre_meliponario:'Unidad',cliente_nombre:'Ana',cliente_apellidos:'Pérez',
    motivo:'Solicitud del propietario',fecha_solicitud:'2026-11-24T12:00:00Z',correo:'PRIVADO'}];
  const r=await api.pendientes(id(1));
  assert.equal(r[0].cliente,'Ana Pérez');assert.equal(f.lecturas,2);
  assert.ok(!JSON.stringify(r).includes('PRIVADO'));
});
test('ambas decisiones utilizan exactamente la firma confirmada y el comentario recortado',async()=>{
  for(const decision of ['aprobar','rechazar']){
    const {f,api}=preparar();
    assert.equal(await api.resolver(id(1),id(2),decision,' Comentario de resolución '),id(2));
    assert.deepEqual(f.escrituras,[{p_solicitud_id:id(2),p_decision:decision,p_comentario:'Comentario de resolución'}]);
  }
});
test('valores inválidos, cuenta inactiva y otro rol impiden resolver',async()=>{
  const {f,api}=preparar();
  await assert.rejects(api.resolver(id(1),id(2),'aprobada','Comentario suficiente'));
  await assert.rejects(api.resolver(id(1),id(2),'aprobar','corto'));
  f.rol=3;
  await assert.rejects(api.resolver(id(1),id(2),'aprobar','Comentario suficiente'));
  f.rol=1;f.activo=false;
  await assert.rejects(api.resolver(id(1),id(2),'rechazar','Comentario suficiente'));
  assert.equal(f.escrituras.length,0);
});
test('una resolución concurrente y una respuesta perdida exigen comprobar la solicitud',async()=>{
  const {f,api}=preparar();
  f.fallo='22023';
  await assert.rejects(api.resolver(id(1),id(2),'aprobar','Comentario suficiente'),/ya fue resuelta/);
  f.fallo='red';
  await assert.rejects(api.resolver(id(1),id(2),'aprobar','Comentario suficiente'),e=>e.incierto===true);
});

test('sin contrato de retiro actualizado, no se aprueba ni se escribe una baja',async()=>{
  const {f,api}=preparar();
  f.retiroError={error:{code:'PGRST202'},status:404};
  await assert.rejects(api.resolver(id(1),id(2),'aprobar','Comentario suficiente'),e=>e.sinEscritura===true);
  assert.equal(f.escrituras.length,0);
  assert.equal(await api.resolver(id(1),id(2),'rechazar','Comentario suficiente'),id(2));
});
test('la comprobación de retiro consulta únicamente como administrador activo',async()=>{
  const {f,api}=preparar();
  f.estado='aprobada';
  assert.deepEqual(await api.estadoRetiro(id(1),id(2)),{registro:id(3),estado:'inactivo',privado:true,bloqueado:true,
    solicitud:'aprobada',comentario:'Comentario guardado',publico:null,verificado:null});
  f.rol=5;await assert.rejects(api.estadoRetiro(id(1),id(2)),/administrador/);
});

test('distingue permisos, versión, registro incorrecto y conexión antes de escribir', async () => {
  const {f,api}=preparar();
  const aprobar=registro=>api.resolver(id(1),id(2),'aprobar','Comentario suficiente',registro);
  f.retiroError={error:{code:'42501'},status:403};
  await assert.rejects(aprobar(id(3)),{code:'PERMISOS'});
  f.retiroError={error:{code:''},status:0};
  await assert.rejects(aprobar(id(3)),{code:'CONEXION'});
  f.retiroError=null;f.version=1;
  await assert.rejects(aprobar(id(3)),{code:'CONTRATO'});
  f.version=2;
  await assert.rejects(aprobar(id(4)),{code:'CONTRATO'});
  assert.deepEqual(f.escrituras,[]);
});

test('doble envío, sesión reemplazada, permisos perdidos y solicitud resuelta', async () => {
  const {f,api}=preparar();
  const aprobar=()=>api.resolver(id(1),id(2),'aprobar','Comentario suficiente',id(3));
  f.sesion=id(4);
  await assert.rejects(aprobar(),{code:'SESION'});
  f.sesion=id(1);f.estado='rechazada';
  await assert.rejects(aprobar(),/ya fue resuelta/);
  assert.equal(f.escrituras.length,0);
  f.estado='pendiente';f.fallo='42501';
  const primera=aprobar();
  await assert.rejects(aprobar(),{code:'EN_CURSO'});
  await assert.rejects(primera,e=>e.incierto && /permiso/.test(e.message));
  assert.equal(f.escrituras.length,1);
  f.fallo=null;f.despues=()=>{f.usuario=id(4);};
  await assert.rejects(aprobar(),e=>e.incierto && /sesión cambió/.test(e.message));
});

test('la respuesta de retiro incompatible indica solo el nombre del campo que no coincide', async () => {
  const { campoRetiroIncompatible } = await import('../src/features/adminDeactivations/deactivationsApi.mjs');
  const base = { version_contrato: 2, meliponario_id: '00000000-0000-4000-8000-000000000102', estado_operativo: 'activo',
    publicacion_bloqueada: false, visibilidad: 'publico', estado_solicitud: 'pendiente', comentario_resolucion: null };
  assert.equal(campoRetiroIncompatible(base), null);
  assert.equal(campoRetiroIncompatible({ ...base, comentario_resolucion: '' }), 'comentario_resolucion');
  assert.equal(campoRetiroIncompatible({ ...base, estado_operativo: 'baja_solicitada' }), 'estado_operativo');
  assert.equal(campoRetiroIncompatible({ ...base, version_contrato: '2' }), 'version_contrato');
});

test('la versión de contrato recibida se describe sin exponer otros valores', async () => {
  const { versionVisible } = await import('../src/features/adminDeactivations/deactivationsApi.mjs');
  assert.equal(versionVisible(1), '1');
  assert.equal(versionVisible(undefined), 'ningún valor');
  assert.equal(versionVisible(null), 'null');
  assert.equal(versionVisible('2'), '"2"');
  assert.equal(versionVisible({ a: 1 }), 'un valor de tipo object');
  assert.equal(versionVisible('x'.repeat(40)), 'un valor de tipo string');
});

test('el contrato jsonb desplegado permite aprobar y rechazar con sus comprobaciones', async () => {
  for(const decision of ['aprobar','rechazar']){
    const {f,api}=preparar();
    f.jsonb=true;
    assert.equal(await api.resolver(id(1),id(2),decision,'Comentario suficiente',id(3)),id(2));
    assert.equal(f.escrituras.length,1);
  }
  const {f,api}=preparar();
  f.jsonb=true;f.estado='aprobada';
  f.jsonbExtra={estado_operativo:'fuera_de_operacion',visibilidad:'privado',publicacion_bloqueada:true,publico:false,retiro_verificado:true};
  const retiro=await api.estadoRetiro(id(1),id(2));
  assert.equal(retiro.verificado,true);assert.equal(retiro.publico,false);assert.equal(retiro.privado,true);
});

test('el contrato jsonb rechaza respuestas de otra solicitud o incompletas', async () => {
  const { campoRetiroIncompatible, resolucionConfirmada } = await import('../src/features/adminDeactivations/deactivationsApi.mjs');
  const base={solicitud_id:id(2),meliponario_id:id(3),estado_solicitud:'pendiente',comentario_resolucion:null,estado_operativo:'activo',
    visibilidad:'publico',publicacion_bloqueada:false,publico:true,visitas_activas:1,retiro_verificado:false};
  assert.equal(campoRetiroIncompatible(base,id(2)),null);
  assert.equal(campoRetiroIncompatible(base,id(9)),'solicitud_id');
  assert.equal(campoRetiroIncompatible({...base,publico:undefined},id(2)),'publico');
  assert.equal(campoRetiroIncompatible({...base,visitas_activas:-1},id(2)),'visitas_activas');
  assert.equal(campoRetiroIncompatible(null,id(2)),'respuesta');
  const aprobada={solicitud_id:id(2),estado:'aprobada',visibilidad:'privado',publicacion_bloqueada:true,publico:false};
  assert.equal(resolucionConfirmada(aprobada,id(2),'aprobar'),true);
  assert.equal(resolucionConfirmada({...aprobada,publico:true},id(2),'aprobar'),false);
  assert.equal(resolucionConfirmada({...aprobada,estado:'rechazada'},id(2),'aprobar'),false);
  assert.equal(resolucionConfirmada({...aprobada,solicitud_id:id(9)},id(2),'aprobar'),false);
  assert.equal(resolucionConfirmada(id(2),id(2),'rechazar'),true);
});

test('una baja que el servidor no pudo completar no queda como resultado incierto', async () => {
  const {f,api}=preparar();
  f.jsonb=true;f.fallo='P0001';
  await assert.rejects(api.resolver(id(1),id(2),'aprobar','Comentario suficiente',id(3)),e=>e.code==='BAJA_INCOMPLETA' && !e.incierto);
  f.fallo='P0002';
  await assert.rejects(api.resolver(id(1),id(2),'aprobar','Comentario suficiente',id(3)),{code:'SOLICITUD_AUSENTE'});
  f.fallo=null;f.retiroError={error:{code:'P0002'},status:400};
  await assert.rejects(api.estadoRetiro(id(1),id(2)),{code:'SOLICITUD_AUSENTE'});
});
