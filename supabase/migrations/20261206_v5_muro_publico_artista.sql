-- ============================================================================
-- MIGRACIÓN v5.0: Muro Público del Artista (trayectoria + muestras multimedia)
-- Archivo: supabase/migrations/20261206_v5_muro_publico_artista.sql
-- Propósito:
--   1. Agregar columnas `trayectoria` y `muestras_multimedia` (JSONB) a
--      `public.perfiles_profesores` con límites estrictos y validación de esquema.
--   2. Reforzar la vista pública `public.docentes_publicos_v5` sin PII.
--   3. Permitir que cada docente verificado gestione su propio muro sin poder
--      alterar `verificado_fundaoboe` ni editar perfiles ajenos.
-- ============================================================================

BEGIN;

-- 1. Columnas artísticas del muro público en perfiles_profesores
ALTER TABLE public.perfiles_profesores
  ADD COLUMN IF NOT EXISTS trayectoria TEXT DEFAULT '';

ALTER TABLE public.perfiles_profesores
  ADD COLUMN IF NOT EXISTS muestras_multimedia JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 2. Restricciones de integridad y límites anti-abuso
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_prof_trayectoria_longitud'
  ) THEN
    ALTER TABLE public.perfiles_profesores
      ADD CONSTRAINT chk_prof_trayectoria_longitud
      CHECK (trayectoria IS NULL OR char_length(trayectoria) <= 1200);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_prof_muestras_array_limite'
  ) THEN
    ALTER TABLE public.perfiles_profesores
      ADD CONSTRAINT chk_prof_muestras_array_limite
      CHECK (
        jsonb_typeof(muestras_multimedia) = 'array'
        AND jsonb_array_length(muestras_multimedia) <= 6
      );
  END IF;
END $$;

-- 3. Trigger de protección: un docente puede actualizar su muro artístico pero
--    NO puede auto-aprobarse `verificado_fundaoboe` si no es administrador.
CREATE OR REPLACE FUNCTION public.proteger_campos_sensibles_profesor()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.es_admin_atril() THEN
    IF TG_OP = 'INSERT' THEN
      NEW.verificado_fundaoboe := EXISTS (
        SELECT 1
        FROM public.usuarios u
        WHERE u.id = auth.uid()
          AND u.rol = 'docente'
          AND u.estado_verificacion = 'verificado'
      );
    ELSIF TG_OP = 'UPDATE' THEN
      NEW.verificado_fundaoboe := OLD.verificado_fundaoboe;
      NEW.user_id := OLD.user_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_proteger_campos_sensibles_profesor ON public.perfiles_profesores;
CREATE TRIGGER trg_proteger_campos_sensibles_profesor
  BEFORE INSERT OR UPDATE ON public.perfiles_profesores
  FOR EACH ROW
  EXECUTE FUNCTION public.proteger_campos_sensibles_profesor();

-- 4. Política RLS para que el docente verificado gestione su propio muro
DROP POLICY IF EXISTS "profesores_insert_propio_verificado" ON public.perfiles_profesores;
CREATE POLICY "profesores_insert_propio_verificado"
  ON public.perfiles_profesores
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.es_admin_atril()
    OR (
      auth.uid() = user_id
      AND EXISTS (
        SELECT 1
        FROM public.usuarios u
        WHERE u.id = auth.uid()
          AND u.rol = 'docente'
          AND u.estado_verificacion = 'verificado'
      )
    )
  );

-- 5. Actualizar vista pública `docentes_publicos_v5` con trayectoria y muestras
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

COMMIT;
