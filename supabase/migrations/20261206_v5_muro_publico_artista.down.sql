-- ============================================================================
-- ROLLBACK (DOWN) — Muro Público del Artista (20261206)
-- Archivo: supabase/migrations/20261206_v5_muro_publico_artista.down.sql
-- ============================================================================

BEGIN;

DROP POLICY IF EXISTS "profesores_insert_propio_verificado" ON public.perfiles_profesores;
DROP TRIGGER IF EXISTS trg_proteger_campos_sensibles_profesor ON public.perfiles_profesores;
DROP FUNCTION IF EXISTS public.proteger_campos_sensibles_profesor();

DROP VIEW IF EXISTS public.docentes_publicos_v5;
CREATE OR REPLACE VIEW public.docentes_publicos_v5 AS
SELECT
  p.id,
  p.user_id,
  COALESCE(NULLIF(trim(p.nombre_publico), ''), 'Maestro Verificado Fundaoboe') AS nombre_publico,
  p.bio,
  p.area_principal,
  p.areas_certificadas,
  p.instrumentos,
  p.modalidades,
  p.nivel_docente,
  p.verificado_fundaoboe,
  p.created_at
FROM public.perfiles_profesores p
WHERE p.verificado_fundaoboe = TRUE;

GRANT SELECT ON public.docentes_publicos_v5 TO anon, authenticated;

ALTER TABLE public.perfiles_profesores
  DROP CONSTRAINT IF EXISTS chk_prof_muestras_array_limite,
  DROP CONSTRAINT IF EXISTS chk_prof_trayectoria_longitud;

ALTER TABLE public.perfiles_profesores
  DROP COLUMN IF EXISTS muestras_multimedia,
  DROP COLUMN IF EXISTS trayectoria;

COMMIT;
