-- ============================================================================
-- ARCHIVO: supabase/migrations/20261204_v5_resenas_valoraciones.down.sql
-- PROYECTO: ATRIL v5.0 (Reversión Segura — US-06 Reseñas y Valoraciones)
-- ============================================================================

BEGIN;

DROP POLICY IF EXISTS "resenas_delete_own_or_admin" ON public.resenas_profesores;
DROP POLICY IF EXISTS "resenas_update_own_or_admin" ON public.resenas_profesores;
DROP POLICY IF EXISTS "resenas_insert_estudiante_verificado" ON public.resenas_profesores;
DROP POLICY IF EXISTS "resenas_select_public" ON public.resenas_profesores;

DROP TABLE IF EXISTS public.resenas_profesores;

DROP FUNCTION IF EXISTS public.es_estudiante_verificado_atril();

NOTIFY pgrst, 'reload schema';

COMMIT;
