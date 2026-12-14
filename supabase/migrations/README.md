# Migraciones de Base de Datos Versionadas — ATRIL v5.0

> **Política DoD (Criterios #12 y #13):** Todo cambio de esquema o de políticas RLS en Supabase/PostgreSQL debe quedar versionado en este directorio con su script de aplicación (`.sql`) y su script de reversión (`.down.sql`). **Están prohibidos los cambios manuales directos en la base de datos de staging o producción sin archivo versionado.**

## Inventario de Migraciones

| Versión | Archivo UP (Aplicar) | Archivo DOWN (Revertir) | Propósito |
|---|---|---|---|
| `20261118` | `20261118_v5_mvp_verification_chat.sql` | `20261118_v5_mvp_verification_chat.down.sql` | Extiende `public.usuarios` (estado de verificación, LOPNNA representante), crea `conversaciones`, `mensajes`, trigger de timestamp y políticas RLS. |
| `20261122` | `20261122_v5_stride_rls_hardening.sql` | `20261122_v5_stride_rls_hardening.down.sql` | Mitigación STRIDE (Information Disclosure): elimina cláusulas `OR TRUE` y restringe lectura en `public.usuarios`. |
| `20261123` | `20261123_v5_fix_rls_and_profesores.sql` | `20261123_v5_fix_rls_and_profesores.down.sql` | Corrige recursión RLS (`42P17`) con `es_admin_atril()`, crea `public.perfiles_profesores`, sincroniza `auth.users` → `public.usuarios` y activa Realtime en `mensajes`. |
| `20261204` | `20261204_v5_resenas_valoraciones.sql` | `20261204_v5_resenas_valoraciones.down.sql` | Crea tabla `public.resenas_profesores` (US-06: 1–5 estrellas, comentario 5..500, UNIQUE por par), `es_estudiante_verificado_atril()`, políticas RLS y Realtime. |
| `20261205` | `20261205_v5_security_rls_and_indexes.sql` | `20261205_v5_security_rls_and_indexes.down.sql` | Auditoría integral de seguridad y escalabilidad: cierra escalación a admin, elimina exposición PII en `usuarios` con vista pública `docentes_publicos_v5`, cierra `movimientos_escrow`, endurece `perfiles_profesores`/`conversaciones`/`mensajes`/`resenas_profesores`, añade constraint LOPNNA e índices de consulta. |
| `20261206` | `20261206_v5_muro_publico_artista.sql` | `20261206_v5_muro_publico_artista.down.sql` | Muro Público del Artista: añade `trayectoria` y `muestras_multimedia` (JSONB, máximo 6 enlaces), trigger de protección sobre `verificado_fundaoboe`, RLS propia del docente verificado y actualización de `docentes_publicos_v5`. |
| `20261207` | `20261207_v5_seguidores_profesores.sql` | `20261207_v5_seguidores_profesores.down.sql` | Crea `public.seguidores_profesores` (`UNIQUE(alumno_id, profesor_id)`), índices y RLS estricta para la sección Explorar / Siguiendo del Muro de Artistas. |
| `20261208` | `20261208_v5_virginia_auth_doc_and_wall.sql` | `20261208_v5_virginia_auth_doc_and_wall.down.sql` | Agrega `muro_publico` en `public.perfiles_profesores`, actualiza `public.docentes_publicos_v5`, crea índice en `upper(cedula_identidad)` y función `resolver_correo_por_documento(TEXT)` para login por documento. |

## Ejecución Reproducible y Rollback

```bash
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261118_v5_mvp_verification_chat.sql
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261122_v5_stride_rls_hardening.sql
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261123_v5_fix_rls_and_profesores.sql
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261204_v5_resenas_valoraciones.sql
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261205_v5_security_rls_and_indexes.sql
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261206_v5_muro_publico_artista.sql
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261207_v5_seguidores_profesores.sql
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261208_v5_virginia_auth_doc_and_wall.sql

# Revertir última migración (Rollback controlado)
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261208_v5_virginia_auth_doc_and_wall.down.sql
```
