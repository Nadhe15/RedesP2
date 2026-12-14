-- ============================================================================
-- MIGRACIÓN v5.0: Seguidores de Profesores (Muro Explorativo / Siguiendo)
-- Archivo: supabase/migrations/20261207_v5_seguidores_profesores.sql
-- Propósito:
--   1. Crear tabla `public.seguidores_profesores` para que estudiantes verificados
--      sigan a profesores acreditados y filtren su vista "Siguiendo" en el Muro.
--   2. Garantizar unicidad por par (alumno_id, profesor_id), índices de consulta
--      y políticas RLS estrictas (sin exposición de PII de alumnos ni LOPNNA).
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.seguidores_profesores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  alumno_id UUID NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
  profesor_id UUID NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_seguidor_alumno_profesor UNIQUE (alumno_id, profesor_id),
  CONSTRAINT chk_seguidor_no_autoreferencia CHECK (alumno_id <> profesor_id)
);

CREATE INDEX IF NOT EXISTS idx_seguidores_alumno_id
  ON public.seguidores_profesores (alumno_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_seguidores_profesor_id
  ON public.seguidores_profesores (profesor_id);

ALTER TABLE public.seguidores_profesores ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "seguidores_select_propios" ON public.seguidores_profesores;
CREATE POLICY "seguidores_select_propios"
  ON public.seguidores_profesores
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() = alumno_id
    OR public.es_admin_atril()
  );

DROP POLICY IF EXISTS "seguidores_insert_alumno_verificado" ON public.seguidores_profesores;
CREATE POLICY "seguidores_insert_alumno_verificado"
  ON public.seguidores_profesores
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = alumno_id
    AND EXISTS (
      SELECT 1
      FROM public.usuarios u
      WHERE u.id = auth.uid()
        AND u.estado_verificacion = 'verificado'
    )
    AND EXISTS (
      SELECT 1
      FROM public.perfiles_profesores p
      WHERE p.user_id = profesor_id
        AND p.verificado_fundaoboe = TRUE
    )
  );

DROP POLICY IF EXISTS "seguidores_delete_propio" ON public.seguidores_profesores;
CREATE POLICY "seguidores_delete_propio"
  ON public.seguidores_profesores
  FOR DELETE
  TO authenticated
  USING (
    auth.uid() = alumno_id
    OR public.es_admin_atril()
  );

COMMIT;
