-- ============================================================================
-- ARCHIVO: supabase/migrations/20261204_v5_resenas_valoraciones.sql
-- PROYECTO: ATRIL v5.0 (Sprint 2 — US-06: Reseñas y Valoraciones Post-Actividad)
-- PROPÓSITO:
--   1. Crear tabla `public.resenas_profesores` para registrar calificaciones de
--      1 a 5 estrellas y comentarios al terminar una clase con un docente.
--   2. Garantizar integridad:
--      - Rango de calificación 1..5 (`CHECK (calificacion BETWEEN 1 AND 5)`).
--      - Comentario obligatorio entre 5 y 500 caracteres.
--      - Una reseña activa por par (alumno_id, profesor_id), editable por el alumno.
--      - Impide autocalificación (`CHECK (alumno_id <> profesor_id)`).
--   3. Políticas RLS no recursivas (SECURITY DEFINER `es_estudiante_verificado_atril()`)
--      y habilitación de Realtime para actualizaciones en vivo en el perfil docente.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. FUNCIÓN AUXILIAR SECURITY DEFINER PARA VALIDAR ESTUDIANTE VERIFICADO
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.es_estudiante_verificado_atril()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.usuarios
    WHERE id = auth.uid()
      AND estado_verificacion = 'verificado'
      AND LOWER(TRIM(rol::TEXT)) IN (
        'estudiante',
        'alumno_tutor',
        'representante',
        'tutor',
        'alumno'
      )
  );
$$;

REVOKE ALL ON FUNCTION public.es_estudiante_verificado_atril() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.es_estudiante_verificado_atril() TO anon, authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 2. TABLA: public.resenas_profesores
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.resenas_profesores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profesor_id UUID NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
  alumno_id UUID NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
  nombre_alumno TEXT NOT NULL,
  area_catedra TEXT NOT NULL DEFAULT 'Oboe Sinfónico',
  calificacion SMALLINT NOT NULL CHECK (calificacion BETWEEN 1 AND 5),
  comentario TEXT NOT NULL CHECK (char_length(trim(comentario)) BETWEEN 5 AND 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT resenas_alumno_profesor_unique UNIQUE (alumno_id, profesor_id),
  CONSTRAINT resenas_sin_autocalificacion CHECK (alumno_id <> profesor_id)
);

CREATE INDEX IF NOT EXISTS idx_resenas_profesor_created
  ON public.resenas_profesores(profesor_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_resenas_alumno_id
  ON public.resenas_profesores(alumno_id);

-- ----------------------------------------------------------------------------
-- 3. SEGURIDAD A NIVEL DE FILA (RLS)
-- ----------------------------------------------------------------------------
ALTER TABLE public.resenas_profesores ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "resenas_select_public" ON public.resenas_profesores;
CREATE POLICY "resenas_select_public"
  ON public.resenas_profesores
  FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS "resenas_insert_estudiante_verificado" ON public.resenas_profesores;
CREATE POLICY "resenas_insert_estudiante_verificado"
  ON public.resenas_profesores
  FOR INSERT
  WITH CHECK (
    auth.uid() = alumno_id
    AND alumno_id <> profesor_id
    AND (public.es_estudiante_verificado_atril() OR public.es_admin_atril())
  );

DROP POLICY IF EXISTS "resenas_update_own_or_admin" ON public.resenas_profesores;
CREATE POLICY "resenas_update_own_or_admin"
  ON public.resenas_profesores
  FOR UPDATE
  USING (auth.uid() = alumno_id OR public.es_admin_atril())
  WITH CHECK (
    (auth.uid() = alumno_id AND alumno_id <> profesor_id)
    OR public.es_admin_atril()
  );

DROP POLICY IF EXISTS "resenas_delete_own_or_admin" ON public.resenas_profesores;
CREATE POLICY "resenas_delete_own_or_admin"
  ON public.resenas_profesores
  FOR DELETE
  USING (auth.uid() = alumno_id OR public.es_admin_atril());

-- ----------------------------------------------------------------------------
-- 4. HABILITAR SUPABASE REALTIME Y RECARGAR ESQUEMA POSTGREST
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (
       SELECT 1
       FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime'
         AND schemaname = 'public'
         AND tablename = 'resenas_profesores'
     ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.resenas_profesores;
  END IF;
END
$$;

NOTIFY pgrst, 'reload schema';

COMMIT;
