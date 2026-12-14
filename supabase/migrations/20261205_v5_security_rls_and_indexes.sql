-- ============================================================================
-- ARCHIVO: supabase/migrations/20261205_v5_security_rls_and_indexes.sql
-- PROYECTO: ATRIL v5.0 (Fundaoboe — Auditoría Integral de Seguridad y Escalabilidad)
-- PROPÓSITO (SEG-01..06, ROB-03, ROB-04):
--   1. Cerrar escalación a Superadmin (SEG-01):
--      - `es_admin_atril()` exige `estado_verificacion = 'verificado'`.
--      - Trigger `fn_sincronizar_usuario_desde_auth` nunca acepta 'admin' desde
--        `raw_user_meta_data` y elimina la auto-confirmación forzada de emails (SEG-04).
--      - Trigger `fn_proteger_columnas_criticas_usuario` impide que usuarios no-admin
--        modifiquen `rol` o `estado_verificacion`.
--   2. Cerrar fuga de PII (SEG-02 y SEG-03):
--      - Bloquear acceso anónimo y escrituras cliente a `public.movimientos_escrow`.
--      - Remover exposición de todas las columnas de `public.usuarios` a `anon`.
--      - Exponer `nombre_publico` en `public.perfiles_profesores` y vista segura
--        `public.docentes_publicos_v5` sin email, teléfono ni cédula.
--   3. Endurecer RLS en `perfiles_profesores`, `conversaciones`, `mensajes` y
--      `resenas_profesores` (SEG-05) + constraint LOPNNA (SEG-06).
--   4. Unificar modalidades a 100 % online (`online_en_vivo`, ROB-04) y añadir
--      índices SQL en columnas de filtrado y ordenamiento (ROB-03).
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. FUNCIONES AUXILIARES SECURITY DEFINER (SIN RECURSIÓN RLS)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.es_admin_atril()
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
      AND LOWER(TRIM(rol::TEXT)) IN ('admin', 'administrador', 'superadmin')
  );
$$;

REVOKE ALL ON FUNCTION public.es_admin_atril() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.es_admin_atril() TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.es_usuario_verificado_atril()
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
  );
$$;

REVOKE ALL ON FUNCTION public.es_usuario_verificado_atril() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.es_usuario_verificado_atril() TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.es_docente_verificado_atril(target_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.perfiles_profesores
    WHERE user_id = target_id
      AND verificado_fundaoboe = TRUE
  );
$$;

REVOKE ALL ON FUNCTION public.es_docente_verificado_atril(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.es_docente_verificado_atril(UUID) TO anon, authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 2. PROTECCIÓN DE COLUMNAS CRÍTICAS Y CONSTRAINT LOPNNA EN public.usuarios
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_proteger_columnas_criticas_usuario()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Permitir cambios administrativos desde service_role (auth.uid() IS NULL) o admin verificado
  IF auth.uid() IS NOT NULL AND NOT public.es_admin_atril() THEN
    IF NEW.rol IS DISTINCT FROM OLD.rol THEN
      RAISE EXCEPTION 'Operación denegada: solo un administrador verificado puede cambiar el rol.'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.estado_verificacion IS DISTINCT FROM OLD.estado_verificacion THEN
      RAISE EXCEPTION 'Operación denegada: solo un administrador verificado puede cambiar estado_verificacion.'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_proteger_columnas_criticas_usuario ON public.usuarios;
CREATE TRIGGER trg_proteger_columnas_criticas_usuario
  BEFORE UPDATE ON public.usuarios
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_proteger_columnas_criticas_usuario();

-- Constraint LOPNNA (NOT VALID para no romper filas históricas, aplicado en todo INSERT/UPDATE futuro)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'usuarios_lopnna_representante_check'
  ) THEN
    ALTER TABLE public.usuarios
      ADD CONSTRAINT usuarios_lopnna_representante_check
      CHECK (
        NOT COALESCE(es_menor, FALSE)
        OR (
          char_length(trim(COALESCE(nombre_representante, ''))) >= 3
          AND char_length(trim(COALESCE(cedula_representante, ''))) >= 5
        )
      ) NOT VALID;
  END IF;
END
$$;

-- Cerrar exposición pública de PII de docentes en public.usuarios (SEG-03)
DROP POLICY IF EXISTS "usuarios_select_own_or_admin" ON public.usuarios;
CREATE POLICY "usuarios_select_own_or_admin"
  ON public.usuarios
  FOR SELECT
  USING (
    auth.uid() = id
    OR public.es_admin_atril()
  );

DROP POLICY IF EXISTS "usuarios_insert_own" ON public.usuarios;
CREATE POLICY "usuarios_insert_own"
  ON public.usuarios
  FOR INSERT
  WITH CHECK (
    (
      auth.uid() = id
      AND LOWER(TRIM(rol::TEXT)) IN ('estudiante', 'docente')
      AND estado_verificacion = 'pendiente'
    )
    OR public.es_admin_atril()
  );

DROP POLICY IF EXISTS "usuarios_update_own_or_admin" ON public.usuarios;
CREATE POLICY "usuarios_update_own_or_admin"
  ON public.usuarios
  FOR UPDATE
  USING (auth.uid() = id OR public.es_admin_atril())
  WITH CHECK (auth.uid() = id OR public.es_admin_atril());

-- ----------------------------------------------------------------------------
-- 3. TRIGGER DE REGISTRO AUTH SIN ESCALACIÓN A ADMIN NI AUTO-CONFIRMACIÓN FORZADA
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_sincronizar_usuario_desde_auth()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rol_meta TEXT;
  v_rol_seguro TEXT;
  v_es_menor BOOLEAN;
  v_tipo_est TEXT;
BEGIN
  v_rol_meta := LOWER(TRIM(COALESCE(NEW.raw_user_meta_data->>'rol', 'estudiante')));
  -- SEG-01: Nunca aceptar 'admin' desde metadatos controlados por el cliente
  IF v_rol_meta IN ('docente', 'profesor_docente', 'profesor') THEN
    v_rol_seguro := 'docente';
  ELSE
    v_rol_seguro := 'estudiante';
  END IF;

  v_es_menor := COALESCE((NEW.raw_user_meta_data->>'es_menor')::BOOLEAN, FALSE);
  v_tipo_est := CASE
    WHEN v_rol_seguro = 'estudiante' THEN
      COALESCE(
        NULLIF(TRIM(NEW.raw_user_meta_data->>'tipo_estudiante'), ''),
        CASE WHEN v_es_menor THEN 'apoderado' ELSE 'estudiante_adulto' END
      )
    ELSE NULL
  END;

  INSERT INTO public.usuarios (
    id,
    email,
    nombre_completo,
    rol,
    estado_verificacion,
    tipo_estudiante,
    cedula_identidad,
    telefono,
    es_menor,
    nombre_representante,
    cedula_representante,
    area_docente
  )
  VALUES (
    NEW.id,
    LOWER(TRIM(NEW.email)),
    COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'nombre_completo'), ''), 'Usuario ATRIL'),
    v_rol_seguro,
    'pendiente',
    v_tipo_est,
    NULLIF(TRIM(NEW.raw_user_meta_data->>'cedula_identidad'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'telefono'), ''),
    v_es_menor,
    NULLIF(TRIM(NEW.raw_user_meta_data->>'nombre_representante'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'cedula_representante'), ''),
    CASE WHEN v_rol_seguro = 'docente'
      THEN COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'area_docente'), ''), 'Oboe Sinfónico')
      ELSE NULL
    END
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. DIRECTORIO PÚBLICO DE DOCENTES SIN PII (SEG-03, SEG-05, ROB-04)
-- ----------------------------------------------------------------------------
ALTER TABLE public.perfiles_profesores
  ADD COLUMN IF NOT EXISTS nombre_publico TEXT;

UPDATE public.perfiles_profesores p
SET nombre_publico = u.nombre_completo
FROM public.usuarios u
WHERE p.user_id = u.id
  AND (p.nombre_publico IS NULL OR trim(p.nombre_publico) = '');

-- Asegurar modalidad 100 % online en fichas existentes
UPDATE public.perfiles_profesores
SET modalidades = ARRAY['online_en_vivo']::TEXT[]
WHERE modalidades IS NULL OR NOT ('online_en_vivo' = ANY(modalidades)) OR 'presencial_caracas' = ANY(modalidades);

-- Impedir que un no-admin se auto-verifique en perfiles_profesores (SEG-05)
CREATE OR REPLACE FUNCTION public.fn_proteger_verificado_profesor()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.es_admin_atril() THEN
    IF TG_OP = 'INSERT' THEN
      NEW.verificado_fundaoboe := FALSE;
    ELSIF TG_OP = 'UPDATE' AND NEW.verificado_fundaoboe IS DISTINCT FROM OLD.verificado_fundaoboe THEN
      RAISE EXCEPTION 'Operación denegada: solo un administrador verificado puede cambiar verificado_fundaoboe.'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_proteger_verificado_profesor ON public.perfiles_profesores;
CREATE TRIGGER trg_proteger_verificado_profesor
  BEFORE INSERT OR UPDATE ON public.perfiles_profesores
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_proteger_verificado_profesor();

-- Sincronización automática de perfil docente 100 % online con nombre_publico
CREATE OR REPLACE FUNCTION public.fn_sync_perfil_profesor_verificado()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_area TEXT;
BEGIN
  IF LOWER(TRIM(NEW.rol::TEXT)) IN ('docente', 'profesor_docente', 'profesor') THEN
    v_area := COALESCE(NULLIF(TRIM(NEW.area_docente), ''), 'Oboe Sinfónico');
    INSERT INTO public.perfiles_profesores (
      user_id,
      nombre_publico,
      bio,
      area_principal,
      areas_certificadas,
      instrumentos,
      modalidades,
      verificado_fundaoboe,
      nivel_docente
    )
    VALUES (
      NEW.id,
      NEW.nombre_completo,
      'Docente acreditado por el comité académico de Fundaoboe en la cátedra de ' || v_area || '.',
      v_area,
      ARRAY[v_area]::TEXT[],
      ARRAY[v_area]::TEXT[],
      ARRAY['online_en_vivo']::TEXT[],
      (NEW.estado_verificacion = 'verificado'),
      'Docente Certificado • Aval Fundaoboe'
    )
    ON CONFLICT (user_id) DO UPDATE
      SET nombre_publico = EXCLUDED.nombre_publico,
          verificado_fundaoboe = (NEW.estado_verificacion = 'verificado'),
          area_principal = COALESCE(NULLIF(TRIM(NEW.area_docente), ''), public.perfiles_profesores.area_principal),
          modalidades = ARRAY['online_en_vivo']::TEXT[];
  END IF;
  RETURN NEW;
END;
$$;

-- Vista pública explícitamente sin PII (solo campos académicos públicos)
CREATE OR REPLACE VIEW public.docentes_publicos_v5 AS
SELECT
  p.id,
  p.user_id,
  COALESCE(NULLIF(TRIM(p.nombre_publico), ''), 'Maestro Verificado Fundaoboe') AS nombre_publico,
  p.bio,
  p.area_principal,
  p.areas_certificadas,
  p.instrumentos,
  p.modalidades,
  p.nivel_docente,
  p.verificado_fundaoboe
FROM public.perfiles_profesores p
WHERE p.verificado_fundaoboe = TRUE;

GRANT SELECT ON public.docentes_publicos_v5 TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 5. CERRAR TABLA LEGADA movimientos_escrow (SEG-02)
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'movimientos_escrow'
  ) THEN
    EXECUTE 'ALTER TABLE public.movimientos_escrow ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS "movimientos_escrow_deny_all_clients" ON public.movimientos_escrow';
    EXECUTE 'CREATE POLICY "movimientos_escrow_deny_all_clients" ON public.movimientos_escrow FOR ALL USING (FALSE) WITH CHECK (FALSE)';
  END IF;
END
$$;

-- ----------------------------------------------------------------------------
-- 6. ENDURECER RLS DE conversaciones, mensajes Y resenas_profesores (SEG-05)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "conversaciones_insert_participante" ON public.conversaciones;
CREATE POLICY "conversaciones_insert_participante"
  ON public.conversaciones
  FOR INSERT
  WITH CHECK (
    (
      (auth.uid() = alumno_id OR auth.uid() = profesor_id)
      AND public.es_usuario_verificado_atril()
      AND public.es_docente_verificado_atril(profesor_id)
      AND alumno_id <> profesor_id
    )
    OR public.es_admin_atril()
  );

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'mensajes_contenido_max_len_check'
  ) THEN
    ALTER TABLE public.mensajes
      ADD CONSTRAINT mensajes_contenido_max_len_check
      CHECK (char_length(trim(contenido)) BETWEEN 1 AND 2000) NOT VALID;
  END IF;
END
$$;

DROP POLICY IF EXISTS "mensajes_insert_participantes" ON public.mensajes;
CREATE POLICY "mensajes_insert_participantes"
  ON public.mensajes
  FOR INSERT
  WITH CHECK (
    auth.uid() = remitente_id
    AND public.es_usuario_verificado_atril()
    AND EXISTS (
      SELECT 1
      FROM public.conversaciones c
      WHERE c.id = conversacion_id
        AND (c.alumno_id = auth.uid() OR c.profesor_id = auth.uid())
    )
  );

-- Impedir alterar contenido o remitente de un mensaje al marcar leído
CREATE OR REPLACE FUNCTION public.fn_proteger_inmutabilidad_mensaje()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.es_admin_atril() THEN
    IF NEW.contenido IS DISTINCT FROM OLD.contenido
       OR NEW.remitente_id IS DISTINCT FROM OLD.remitente_id
       OR NEW.conversacion_id IS DISTINCT FROM OLD.conversacion_id THEN
      RAISE EXCEPTION 'Operación denegada: los mensajes enviados son inmutables.'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_proteger_inmutabilidad_mensaje ON public.mensajes;
CREATE TRIGGER trg_proteger_inmutabilidad_mensaje
  BEFORE UPDATE ON public.mensajes
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_proteger_inmutabilidad_mensaje();

DROP POLICY IF EXISTS "mensajes_update_participantes" ON public.mensajes;
CREATE POLICY "mensajes_update_participantes"
  ON public.mensajes
  FOR UPDATE
  USING (
    public.es_usuario_verificado_atril()
    AND EXISTS (
      SELECT 1
      FROM public.conversaciones c
      WHERE c.id = conversacion_id
        AND (c.alumno_id = auth.uid() OR c.profesor_id = auth.uid())
    )
  )
  WITH CHECK (
    public.es_usuario_verificado_atril()
    AND EXISTS (
      SELECT 1
      FROM public.conversaciones c
      WHERE c.id = conversacion_id
        AND (c.alumno_id = auth.uid() OR c.profesor_id = auth.uid())
    )
  );

-- Endurecer resenas_profesores (validar profesor verificado + exigir estudiante verificado en UPDATE)
DROP POLICY IF EXISTS "resenas_insert_estudiante_verificado" ON public.resenas_profesores;
CREATE POLICY "resenas_insert_estudiante_verificado"
  ON public.resenas_profesores
  FOR INSERT
  WITH CHECK (
    (
      auth.uid() = alumno_id
      AND alumno_id <> profesor_id
      AND public.es_estudiante_verificado_atril()
      AND public.es_docente_verificado_atril(profesor_id)
    )
    OR public.es_admin_atril()
  );

DROP POLICY IF EXISTS "resenas_update_own_or_admin" ON public.resenas_profesores;
CREATE POLICY "resenas_update_own_or_admin"
  ON public.resenas_profesores
  FOR UPDATE
  USING (
    (auth.uid() = alumno_id AND public.es_estudiante_verificado_atril())
    OR public.es_admin_atril()
  )
  WITH CHECK (
    (
      auth.uid() = alumno_id
      AND alumno_id <> profesor_id
      AND public.es_estudiante_verificado_atril()
      AND public.es_docente_verificado_atril(profesor_id)
    )
    OR public.es_admin_atril()
  );

-- ----------------------------------------------------------------------------
-- 7. ÍNDICES DE ESCALABILIDAD (ROB-03)
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_usuarios_estado_created
  ON public.usuarios(estado_verificacion, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_perfiles_profesores_verificado
  ON public.perfiles_profesores(verificado_fundaoboe)
  WHERE verificado_fundaoboe = TRUE;

CREATE INDEX IF NOT EXISTS idx_conversaciones_alumno_updated
  ON public.conversaciones(alumno_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_conversaciones_profesor_updated
  ON public.conversaciones(profesor_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_mensajes_conversacion_created
  ON public.mensajes(conversacion_id, created_at ASC);

NOTIFY pgrst, 'reload schema';

COMMIT;
