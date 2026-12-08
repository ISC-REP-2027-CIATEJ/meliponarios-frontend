-- Ejecutar en el editor SQL autorizado. Diagnóstico de solo lectura.
BEGIN TRANSACTION READ ONLY;

SELECT n.nspname AS esquema, p.oid::regprocedure AS firma,
       pg_get_function_result(p.oid) AS retorno,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS ejecuta_anon,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS ejecuta_autenticado,
       pg_get_functiondef(p.oid) AS definicion
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname IN ('public', 'private') AND p.prokind = 'f'
  AND p.proname IN (
    'admin_estado_retiro_baja', 'admin_resolver_desactivacion_meliponario',
    'admin_bandeja_desactivaciones_meliponario', 'admin_configurar_visibilidad_meliponario',
    'recalcular_publicacion_meliponario', 'proteger_publicacion_por_baja',
    'es_meliponario_publico', 'listar_meliponarios_publicos', 'listar_meliponarios_cercanos',
    'listar_imagenes_meliponario', 'imagen_visible_publicamente', 'imagen_mia',
    'puede_ver_foto_perfil', 'aplicar_mfa_en_sesion'
  )
ORDER BY esquema, firma;

SELECT schemaname, tablename, policyname, roles, cmd, qual, with_check
FROM pg_policies
WHERE (schemaname = 'public' AND tablename IN ('perfiles', 'meliponarios', 'solicitudes_desactivacion_meliponario'))
   OR (schemaname = 'storage' AND tablename = 'objects'
       AND (qual LIKE '%kaabmap-perfiles%' OR qual LIKE '%kaabmap-meliponarios%'))
ORDER BY schemaname, tablename, policyname;

SELECT id, public, file_size_limit, allowed_mime_types
FROM storage.buckets WHERE id IN ('kaabmap-perfiles', 'kaabmap-meliponarios');

SELECT has_column_privilege('authenticated', 'public.perfiles', 'foto_perfil_storage', 'SELECT') AS autenticado_lee_ruta,
       has_column_privilege('anon', 'public.perfiles', 'foto_perfil_storage', 'SELECT') AS anon_lee_ruta;

SELECT tgname, pg_get_triggerdef(oid) AS definicion
FROM pg_trigger
WHERE tgrelid IN ('public.meliponarios'::regclass, 'public.solicitudes_desactivacion_meliponario'::regclass)
  AND NOT tgisinternal;

-- Bajas aprobadas con publicación incongruente. Revisar su alcance antes del despliegue.
SELECT s.id AS solicitud_id, m.id AS meliponario_id, s.fecha_resolucion,
       m.estado_operativo, m.visibilidad, m.publicacion_bloqueada,
       private.es_meliponario_publico(m.id) AS visible
FROM public.solicitudes_desactivacion_meliponario s
JOIN public.meliponarios m ON m.id = s.meliponario_id
WHERE s.estado = 'aprobada' AND (m.visibilidad <> 'privado' OR NOT m.publicacion_bloqueada)
ORDER BY s.fecha_resolucion DESC;

ROLLBACK;
