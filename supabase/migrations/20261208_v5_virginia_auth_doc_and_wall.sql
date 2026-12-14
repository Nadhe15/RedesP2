-- ============================================================================
-- MIGRACIÓN v5.0: Login por Documento de Identidad y Visibilidad del Muro Docente
-- Archivo: supabase/migrations/20261208_v5_virginia_auth_doc_and_wall.sql
-- Propósito:
--   1. Agregar columna `muro_publico` (BOOLEAN NOT NULL DEFAULT TRUE) a
--      `public.perfiles_profesores` para permitir que el docente controle si su
--      muro es visible para visitantes públicos.
--   2. Actualizar la vista `public.docentes_publicos_v5` incluyendo `p.muro_publico`
--      y filtrando `p.verificado_fundaoboe = TRUE AND p.muro_publico = TRUE`.
--   3. Crear función `SECURITY DEFINER` `public.resolver_correo_por_documento(TEXT)`
--      para resolver únicamente el correo electrónico asociado a una cédula o
--      pasaporte normalizado durante el inicio de sesión.
--   4. Crear índice funcional B-tree sobre `public.usuarios (upper(cedula_identidad))`.
-- ============================================================================

BEGIN;

-- 1. Visibilidad pública/privada del muro del artista
ALTER TABLE public.perfiles_profesores
  ADD COLUMN IF NOT EXISTS muro_publico BOOLEAN NOT NULL DEFAULT TRUE;

-- 2. Actualizar vista pública `docentes_publicos_v5` con `muro_publico`
DROP VIEW IF EXISTS public.docentes_publicos_v5;
CREATE OR REPLACE VIEW public.docentes_publicos_v5 AS
SELECT
  p.id,
  p.user_id,
  COALESCE(NULLIF(trim(p.nombre_publico), ''), 'Maestro Verificado Fundaoboe') AS nombre_publico,
  p.bio,
  COALESCE(p.trayectoria, '') AS trayectoria,
  p.area_principal,
  p.areas_certificadas,
  p.instrumentos,
  p.modalidades,
  p.nivel_docente,
  p.muestras_multimedia,
  p.verificado_fundaoboe,
  p.muro_publico,
  p.created_at
FROM public.perfiles_profesores p
WHERE p.verificado_fundaoboe = TRUE
  AND p.muro_publico = TRUE;

GRANT SELECT ON public.docentes_publicos_v5 TO anon, authenticated;

-- 3. Índice funcional B-tree para búsqueda insensible a mayúsculas en cedula_identidad
CREATE INDEX IF NOT EXISTS idx_usuarios_cedula_upper
  ON public.usuarios (upper(cedula_identidad));

-- 4. Función segura para resolver correo a partir de cédula/pasaporte en login
CREATE OR REPLACE FUNCTION public.resolver_correo_por_documento(p_documento TEXT)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_documento TEXT;
  v_email TEXT;
BEGIN
  v_documento := upper(regexp_replace(trim(COALESCE(p_documento, '')), '\s+', '', 'g'));
  IF v_documento = '' THEN
    RETURN NULL;
  END IF;

  SELECT u.email
  INTO v_email
  FROM public.usuarios u
  WHERE upper(u.cedula_identidad) = v_documento
     OR upper(regexp_replace(trim(COALESCE(u.cedula_identidad, '')), '\s+', '', 'g')) = v_documento
  ORDER BY u.created_at DESC NULLS LAST
  LIMIT 1;

  RETURN v_email;
END;
$$;

REVOKE ALL ON FUNCTION public.resolver_correo_por_documento(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolver_correo_por_documento(TEXT) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
