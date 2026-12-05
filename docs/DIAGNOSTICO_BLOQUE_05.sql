-- Diagnóstico de solo lectura. Ejecutar en el proyecto de prueba con acceso autorizado.
BEGIN TRANSACTION READ ONLY;

-- Contratos y permisos publicados por el entorno. La ACL no reemplaza las
-- verificaciones de perfil, zona, estado y alcance que realiza cada función.
SELECT n.nspname AS esquema,
       p.proname AS funcion,
       pg_get_function_identity_arguments(p.oid) AS parametros,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_puede_invocar,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS autenticado_puede_invocar,
       pg_get_functiondef(p.oid) AS definicion
FROM pg_catalog.pg_proc AS p
JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
WHERE n.nspname IN ('public', 'private') AND p.prokind = 'f'
  AND p.proname IN (
    'admin_gestionar_grupo_trabajo', 'gestionar_miembro_grupo_trabajo',
    'puede_gestionar_grupo_trabajo', 'coord_mis_grupos_trabajadores',
    'coord_listar_personal_zona', 'gestionar_asignacion_personal_zona',
    'asignar_grupo_trabajo_zona', 'coord_asignar_zona_grupo',
    'km_admin_catalogo_asignaciones', 'km_admin_asignar_zona', 'km_admin_finalizar_asignacion',
    'coord_trabajadores_grupo_visita', 'coord_asignar_visita_grupo',
    'coord_asignar_visita_tecnica', 'coord_bandeja_formularios_tecnicos',
    'obtener_formulario_tecnico', 'coord_tomar_formulario_tecnico', 'coord_resolver_formulario_tecnico'
  )
ORDER BY esquema, funcion, parametros;

-- La membresía y la asignación de zona pueden coexistir o existir por separado.
-- Para acotar al equipo investigado, agregar un filtro por g.id.
SELECT g.id AS equipo_id, g.activo AS equipo_activo, g.zona_id,
       gm.trabajador_id, p.activo AS cuenta_activa,
       EXISTS (
         SELECT 1 FROM public.asignaciones_zona AS a
         WHERE a.usuario_id = gm.trabajador_id AND a.zona_id = g.zona_id
           AND a.fecha_inicio <= now() AND (a.fecha_fin IS NULL OR now() < a.fecha_fin)
       ) AS trabajador_con_cobertura,
       EXISTS (
         SELECT 1 FROM public.asignaciones_zona AS a
         WHERE a.usuario_id = g.coordinador_id AND a.zona_id = g.zona_id
           AND a.fecha_inicio <= now() AND (a.fecha_fin IS NULL OR now() < a.fecha_fin)
       ) AS responsable_con_cobertura
FROM public.grupos_trabajo AS g
JOIN public.grupos_trabajo_miembros AS gm ON gm.grupo_id = g.id
JOIN public.perfiles AS p ON p.id = gm.trabajador_id
WHERE gm.fecha_inicio <= now() AND (gm.fecha_fin IS NULL OR now() < gm.fecha_fin)
ORDER BY g.id, gm.trabajador_id;

SELECT grupo_id, trabajador_id, count(*) AS membresias_abiertas
FROM public.grupos_trabajo_miembros
WHERE fecha_fin IS NULL
GROUP BY grupo_id, trabajador_id
HAVING count(*) > 1;

SELECT meliponario_id, count(*) AS visitas_vigentes
FROM public.asignaciones_visita_tecnica
WHERE estado = 'asignada'
GROUP BY meliponario_id
HAVING count(*) > 1;

ROLLBACK;
