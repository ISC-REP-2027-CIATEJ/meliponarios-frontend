-- Ejecutar en el proyecto de prueba. La consulta no devuelve rutas ni fotografías.
BEGIN TRANSACTION READ ONLY;

SELECT n.nspname AS esquema, p.proname AS funcion,
       pg_get_function_identity_arguments(p.oid) AS argumentos,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS invocable_con_sesion,
       pg_get_functiondef(p.oid) AS definicion
FROM pg_catalog.pg_proc p
JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
WHERE p.prokind = 'f' AND n.nspname IN ('private', 'public')
  AND p.proname IN ('reservar_imagen_meliponario', 'listar_imagenes_meliponario',
    'obtener_solicitud_basica_territorial', 'imagen_revision_basica',
    'imagen_visible_publicamente', 'imagen_mia', 'trabajador_autorizado_solicitud')
ORDER BY esquema, funcion, argumentos;

SELECT policyname, roles, cmd, qual
FROM pg_catalog.pg_policies
WHERE schemaname = 'storage' AND tablename = 'objects'
  AND (policyname LIKE '%kaabmap_fotos%' OR qual LIKE '%imagen_revision_basica%');

SELECT id, public, file_size_limit, allowed_mime_types
FROM storage.buckets WHERE id = 'kaabmap-meliponarios';

SELECT count(*) AS reservas,
       count(o.id) AS archivos_presentes,
       count(*) FILTER (WHERE o.id IS NULL) AS reservas_sin_archivo
FROM public.imagenes_meliponario i
LEFT JOIN storage.objects o ON o.bucket_id = 'kaabmap-meliponarios' AND o.name = i.ruta_storage;

ROLLBACK;
