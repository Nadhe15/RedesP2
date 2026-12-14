-- ============================================================================
-- ROLLBACK (DOWN) — Login por Documento y Visibilidad del Muro (20261208)
-- Archivo: supabase/migrations/20261208_v5_virginia_auth_doc_and_wall.down.sql
-- ============================================================================

BEGIN;

DROP FUNCTION IF EXISTS public.resolver_correo_por_documento(TEXT);

DROP INDEX IF EXISTS public.idx_usuarios_cedula_upper;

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
  p.created_at
FROM public.perfiles_profesores p
WHERE p.verificado_fundaoboe = TRUE;

GRANT SELECT ON public.docentes_publicos_v5 TO anon, authenticated;

ALTER TABLE public.perfiles_profesores
  DROP COLUMN IF EXISTS muro_publico;

NOTIFY pgrst, 'reload schema';

COMMIT;
