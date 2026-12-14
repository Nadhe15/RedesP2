-- ============================================================================
-- ARCHIVO: supabase/migrations/20261205_v5_security_rls_and_indexes.down.sql
-- PROPÓSITO: Rollback reversible de `20261205_v5_security_rls_and_indexes.sql`
-- ============================================================================

BEGIN;

DROP INDEX IF EXISTS public.idx_mensajes_conversacion_created;
DROP INDEX IF EXISTS public.idx_conversaciones_profesor_updated;
DROP INDEX IF EXISTS public.idx_conversaciones_alumno_updated;
DROP INDEX IF EXISTS public.idx_perfiles_profesores_verificado;
DROP INDEX IF EXISTS public.idx_usuarios_estado_created;

DROP TRIGGER IF EXISTS trg_proteger_inmutabilidad_mensaje ON public.mensajes;
DROP FUNCTION IF EXISTS public.fn_proteger_inmutabilidad_mensaje();

DROP TRIGGER IF EXISTS trg_proteger_verificado_profesor ON public.perfiles_profesores;
DROP FUNCTION IF EXISTS public.fn_proteger_verificado_profesor();

DROP TRIGGER IF EXISTS trg_proteger_columnas_criticas_usuario ON public.usuarios;
DROP FUNCTION IF EXISTS public.fn_proteger_columnas_criticas_usuario();

DROP VIEW IF EXISTS public.docentes_publicos_v5;

ALTER TABLE public.usuarios DROP CONSTRAINT IF EXISTS usuarios_lopnna_representante_check;
ALTER TABLE public.mensajes DROP CONSTRAINT IF EXISTS mensajes_contenido_max_len_check;

DROP FUNCTION IF EXISTS public.es_docente_verificado_atril(UUID);
DROP FUNCTION IF EXISTS public.es_usuario_verificado_atril();

NOTIFY pgrst, 'reload schema';

COMMIT;
