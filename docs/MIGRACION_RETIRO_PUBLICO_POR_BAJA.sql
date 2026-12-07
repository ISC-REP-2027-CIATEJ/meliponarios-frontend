-- Propuesta para incorporar a las migraciones del backend después de revisar el diagnóstico.
BEGIN;

CREATE INDEX IF NOT EXISTS solicitudes_desactivacion_aprobada_idx
  ON public.solicitudes_desactivacion_meliponario(meliponario_id) WHERE estado = 'aprobada';

CREATE OR REPLACE FUNCTION public.admin_estado_retiro_baja(p_solicitud_id uuid)
RETURNS TABLE(version_contrato integer, meliponario_id uuid, estado_operativo text,
  visibilidad text, publicacion_bloqueada boolean, estado_solicitud text, comentario_resolucion text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $fn$
BEGIN
  IF (SELECT auth.jwt()->>'aal') IS DISTINCT FROM 'aal2' OR NOT EXISTS (
    SELECT 1 FROM public.perfiles p WHERE p.id = (SELECT auth.uid()) AND p.activo IS TRUE AND p.rol_id = 1
  ) THEN
    RAISE EXCEPTION 'Se requiere una sesión verificada de administración general' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT 2, m.id, m.estado_operativo, m.visibilidad, m.publicacion_bloqueada, s.estado, s.comentario_resolucion
    FROM public.solicitudes_desactivacion_meliponario s
    JOIN public.meliponarios m ON m.id = s.meliponario_id
    WHERE s.id = p_solicitud_id;
END;
$fn$;

CREATE OR REPLACE FUNCTION private.proteger_publicacion_por_baja()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
BEGIN
  IF (NEW.visibilidad = 'publico' OR NEW.publicacion_bloqueada IS FALSE) AND EXISTS (
    SELECT 1 FROM public.solicitudes_desactivacion_meliponario s
    WHERE s.meliponario_id = NEW.id AND s.estado = 'aprobada'
  ) THEN
    NEW.visibilidad := 'privado';
    NEW.publicacion_bloqueada := true;
  END IF;
  RETURN NEW;
END;
$fn$;

CREATE TRIGGER proteger_publicacion_por_baja
BEFORE UPDATE OF visibilidad, publicacion_bloqueada ON public.meliponarios
FOR EACH ROW EXECUTE FUNCTION private.proteger_publicacion_por_baja();

CREATE OR REPLACE FUNCTION public.admin_resolver_desactivacion_meliponario(
  p_solicitud_id uuid, p_decision text, p_comentario text
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_meliponario uuid;
BEGIN
  IF (SELECT auth.jwt()->>'aal') IS DISTINCT FROM 'aal2' THEN
    RAISE EXCEPTION 'Se requiere una sesión verificada de administración general' USING ERRCODE = '42501';
  END IF;
  PERFORM 1 FROM public.perfiles p WHERE p.id = v_actor AND p.activo IS TRUE AND p.rol_id = 1 FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Solo un administrador general activo puede resolver solicitudes' USING ERRCODE = '42501';
  END IF;
  IF p_solicitud_id IS NULL OR p_decision IS NULL OR p_decision NOT IN ('aprobar', 'rechazar')
     OR p_comentario IS NULL OR char_length(btrim(p_comentario)) NOT BETWEEN 10 AND 1000 THEN
    RAISE EXCEPTION 'Decisión y comentario válido requeridos' USING ERRCODE = '22023';
  END IF;

  SELECT s.meliponario_id INTO v_meliponario
  FROM public.solicitudes_desactivacion_meliponario s WHERE s.id = p_solicitud_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Solicitud no encontrada' USING ERRCODE = 'P0002'; END IF;
  PERFORM 1 FROM public.meliponarios m WHERE m.id = v_meliponario FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Meliponario no encontrado' USING ERRCODE = 'P0002'; END IF;

  UPDATE public.solicitudes_desactivacion_meliponario
  SET estado = CASE p_decision WHEN 'aprobar' THEN 'aprobada' ELSE 'rechazada' END,
      resuelta_por = v_actor, comentario_resolucion = btrim(p_comentario), fecha_resolucion = now()
  WHERE id = p_solicitud_id AND estado = 'pendiente';
  IF NOT FOUND THEN RAISE EXCEPTION 'La solicitud ya fue resuelta' USING ERRCODE = '22023'; END IF;

  IF p_decision = 'aprobar' THEN
    UPDATE public.meliponarios
    SET estado_operativo = 'inactivo', visibilidad = 'privado', publicacion_bloqueada = true,
        fecha_actualizacion = now()
    WHERE id = v_meliponario;
    IF NOT EXISTS (
      SELECT 1 FROM public.meliponarios m WHERE m.id = v_meliponario
        AND m.estado_operativo = 'inactivo' AND m.visibilidad = 'privado' AND m.publicacion_bloqueada
    ) OR private.es_meliponario_publico(v_meliponario) THEN
      RAISE EXCEPTION 'El retiro no se pudo confirmar' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN p_solicitud_id;
END;
$fn$;

REVOKE ALL ON FUNCTION private.proteger_publicacion_por_baja() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_estado_retiro_baja(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_resolver_desactivacion_meliponario(uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_estado_retiro_baja(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_resolver_desactivacion_meliponario(uuid,text,text) TO authenticated;

-- Regulariza visibilidad y bloqueo de bajas ya aprobadas. Conserva su estado operativo actual.
UPDATE public.meliponarios m
SET visibilidad = 'privado', publicacion_bloqueada = true, fecha_actualizacion = now()
WHERE (m.visibilidad <> 'privado' OR NOT m.publicacion_bloqueada) AND EXISTS (
  SELECT 1 FROM public.solicitudes_desactivacion_meliponario s
  WHERE s.meliponario_id = m.id AND s.estado = 'aprobada'
);

NOTIFY pgrst, 'reload schema';
COMMIT;
