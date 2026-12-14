-- ============================================================================
-- ROLLBACK (DOWN) — Seguidores de Profesores (20261207)
-- Archivo: supabase/migrations/20261207_v5_seguidores_profesores.down.sql
-- ============================================================================

BEGIN;

DROP POLICY IF EXISTS "seguidores_delete_propio" ON public.seguidores_profesores;
DROP POLICY IF EXISTS "seguidores_insert_alumno_verificado" ON public.seguidores_profesores;
DROP POLICY IF EXISTS "seguidores_select_propios" ON public.seguidores_profesores;
DROP INDEX IF EXISTS public.idx_seguidores_profesor_id;
DROP INDEX IF EXISTS public.idx_seguidores_alumno_id;
DROP TABLE IF EXISTS public.seguidores_profesores;

COMMIT;
