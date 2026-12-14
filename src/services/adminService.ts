// src/services/adminService.ts
/**
 * Servicio de Verificación Administrativa — ATRIL v5.0 (Endurecido: SEG-01, SEG-02, SEG-07, ROB-01..03)
 * - Elimina el backdoor por patrón de correo (`esCorreoSuperadmin`) y la auto-promoción cliente.
 * - Elimina el "Espejo de Nube" en `movimientos_escrow` (cierra fuga de PII y bypass de verificación).
 * - Elimina semillas con PII real hardcodeada del bundle frontend.
 * - Propaga errores reales de Supabase/RLS en vez de simular éxito silenciosamente.
 */
import { supabase } from '../lib/supabase';
import { EstadoVerificacion, RolV5, Usuario } from '../types/atril.types';
import { createCorrelationId, logger } from '../lib/logger';
import { esIdentificadorSeguro } from '../lib/validation';

export type FiltroEstadoVerificacion = EstadoVerificacion | 'todos';

export interface OpcionesListadoAdmin {
  busqueda?: string;
  limit?: number;
  offset?: number;
}

const USUARIOS_CACHE_SESION = new Map<string, Usuario>();

/**
 * Normaliza el rol únicamente a partir del campo `rol` proveniente de PostgreSQL.
 * SEG-01: Jamás infiere ni eleva a `'admin'` a partir del correo electrónico.
 */
export function normalizarRolV5(rolRaw?: string | null): RolV5 {
  const valor = (rolRaw || '').trim().toLowerCase();
  if (
    valor === 'admin' ||
    valor === 'administrador' ||
    valor === 'superadmin' ||
    valor === 'revision_fundaoboe'
  ) {
    return 'admin';
  }
  if (
    valor === 'docente' ||
    valor === 'profesor_docente' ||
    valor === 'profesor'
  ) {
    return 'docente';
  }
  return 'estudiante';
}

export function normalizarEstadoVerificacion(
  estadoRaw?: string | null
): EstadoVerificacion {
  const valor = (estadoRaw || '').trim().toLowerCase();
  if (valor === 'verificado') return 'verificado';
  if (valor === 'suspendido') return 'suspendido';
  return 'pendiente';
}

/**
 * Registra o sincroniza un usuario en la caché de la sesión activa (limpiada en `signOut`).
 */
export function sincronizarUsuarioEnCacheAdmin(usuario: Usuario): void {
  const normalizado: Usuario = {
    ...usuario,
    rol_v5: usuario.rol_v5 ?? normalizarRolV5(usuario.rol),
    estado_verificacion: normalizarEstadoVerificacion(usuario.estado_verificacion),
  };
  USUARIOS_CACHE_SESION.set(normalizado.id, normalizado);
}

export function obtenerUsuarioDeCacheAdmin(userId: string): Usuario | undefined {
  return USUARIOS_CACHE_SESION.get(userId);
}

/**
 * Purga la caché en memoria al cerrar sesión (ROB-01).
 */
export function limpiarCacheAdmin(): void {
  USUARIOS_CACHE_SESION.clear();
}

function mapearFilaAUsuarioV5(row: Record<string, unknown>): Usuario {
  const id = String(row.id || '');
  const email = String(row.email || '');
  const rolBruto = String(row.rol || 'estudiante');
  const rolV5 = normalizarRolV5(rolBruto);
  const estado = normalizarEstadoVerificacion(row.estado_verificacion as string | undefined);

  return {
    id,
    email,
    rol: (rolBruto as Usuario['rol']) || rolV5,
    rol_v5: rolV5,
    estado_verificacion: estado,
    tipo_estudiante: (row.tipo_estudiante as Usuario['tipo_estudiante']) ?? null,
    cedula_identidad: String(row.cedula_identidad || 'No especificada'),
    nombre_completo: String(row.nombre_completo || 'Usuario ATRIL'),
    telefono:
      row.telefono !== undefined && row.telefono !== null ? String(row.telefono) : null,
    es_menor: Boolean(row.es_menor),
    nombre_representante: (row.nombre_representante as string | null) ?? null,
    cedula_representante: (row.cedula_representante as string | null) ?? null,
    area_docente: (row.area_docente as string | null) ?? null,
    created_at: (row.created_at as string | undefined) ?? new Date().toISOString(),
  };
}

function ordenarUsuariosParaAdmin(lista: Usuario[]): Usuario[] {
  const pesoEstado: Record<EstadoVerificacion, number> = {
    pendiente: 0,
    verificado: 1,
    suspendido: 2,
  };
  return [...lista].sort((a, b) => {
    const diffEstado =
      (pesoEstado[a.estado_verificacion] ?? 9) -
      (pesoEstado[b.estado_verificacion] ?? 9);
    if (diffEstado !== 0) return diffEstado;
    return (b.created_at || '').localeCompare(a.created_at || '');
  });
}

/**
 * Lista usuarios registrados en `public.usuarios` filtrables por estado y búsqueda local,
 * con paginación acotada (ROB-03) y propagación explícita de errores (ROB-02).
 */
export async function listarUsuariosVerificacion(
  filtroEstado: FiltroEstadoVerificacion = 'todos',
  opciones?: OpcionesListadoAdmin
): Promise<Usuario[]> {
  const limit = Math.min(200, Math.max(1, opciones?.limit ?? 50));
  const offset = Math.max(0, opciones?.offset ?? 0);

  let query = supabase
    .from('usuarios')
    .select('*')
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (filtroEstado !== 'todos') {
    query = query.eq('estado_verificacion', filtroEstado);
  }

  const { data, error } = await query;

  if (error) {
    logger.error({
      flow: 'admin_verification',
      action: 'listar_usuarios_verificacion',
      actorRole: 'admin',
      status: 'error',
      error,
      errorCode: 'ADMIN_LIST_FAILED',
    });
    throw new Error(
      'No se pudo consultar la lista de solicitudes en Supabase. Verifica tu conexión y permisos de administrador.'
    );
  }

  const mapeados = ((data ?? []) as Record<string, unknown>[]).map((fila) => {
    const u = mapearFilaAUsuarioV5(fila);
    USUARIOS_CACHE_SESION.set(u.id, u);
    return u;
  });

  const termino = (opciones?.busqueda || '').trim().toLowerCase();
  const filtrados = termino
    ? mapeados.filter(
        (u) =>
          u.nombre_completo.toLowerCase().includes(termino) ||
          u.email.toLowerCase().includes(termino) ||
          u.cedula_identidad.toLowerCase().includes(termino) ||
          (u.nombre_representante || '').toLowerCase().includes(termino)
      )
    : mapeados;

  return ordenarUsuariosParaAdmin(filtrados);
}

/**
 * Actualiza `estado_verificacion` directamente en PostgreSQL (`public.usuarios`).
 * Propaga cualquier error de permisos RLS o red sin simular éxito local (SEG-02 / ROB-02).
 */
export async function actualizarEstadoVerificacion(
  userId: string,
  nuevoEstado: EstadoVerificacion
): Promise<Usuario> {
  const correlationId = createCorrelationId('adm');
  const startedAt = Date.now();

  if (!userId || !esIdentificadorSeguro(userId)) {
    const err = new Error('El identificador del usuario (userId) es obligatorio.');
    logger.warn({
      flow: 'admin_verification',
      action: 'actualizar_estado_verificacion',
      correlationId,
      actorRole: 'admin',
      status: 'denied',
      durationMs: Date.now() - startedAt,
      error: err,
      errorCode: 'ADMIN_MISSING_USER_ID',
    });
    throw err;
  }

  const { data, error } = await supabase
    .from('usuarios')
    .update({ estado_verificacion: nuevoEstado })
    .eq('id', userId)
    .select('*')
    .single();

  if (error || !data) {
    const err = new Error(
      'No se pudo actualizar el estado del usuario en Supabase. Verifica tu sesión de administrador e intenta de nuevo.'
    );
    logger.error({
      flow: 'admin_verification',
      action: 'actualizar_estado_verificacion',
      correlationId,
      actorRole: 'admin',
      status: 'error',
      durationMs: Date.now() - startedAt,
      metadata: { targetUserId: userId, nuevoEstado },
      error: error || err,
      errorCode: 'ADMIN_UPDATE_FAILED',
    });
    throw err;
  }

  const actualizado = mapearFilaAUsuarioV5({
    ...(data as Record<string, unknown>),
    estado_verificacion: nuevoEstado,
  });
  USUARIOS_CACHE_SESION.set(actualizado.id, actualizado);

  // Sincronizar ficha pública 100 % online del docente en perfiles_profesores
  if (actualizado.rol_v5 === 'docente') {
    const area = actualizado.area_docente || 'Oboe Sinfónico';
    const basePayload = {
      user_id: actualizado.id,
      bio: `Docente acreditado por el comité académico de Fundaoboe en la cátedra de ${area}.`,
      area_principal: area,
      areas_certificadas: [area],
      instrumentos: [area],
      modalidades: ['online_en_vivo'],
      verificado_fundaoboe: nuevoEstado === 'verificado',
      nivel_docente: 'Docente Certificado • Aval Fundaoboe',
    };
    const { error: upsertErr } = await supabase
      .from('perfiles_profesores')
      .upsert(
        [{ ...basePayload, nombre_publico: actualizado.nombre_completo }],
        { onConflict: 'user_id' }
      );
    if (upsertErr && (upsertErr.message || '').toLowerCase().includes('nombre_publico')) {
      await supabase
        .from('perfiles_profesores')
        .upsert([basePayload], { onConflict: 'user_id' });
    }
  }

  logger.info({
    flow: 'admin_verification',
    action: 'actualizar_estado_verificacion',
    correlationId,
    actorRole: 'admin',
    status: 'ok',
    durationMs: Date.now() - startedAt,
    metadata: { targetUserId: userId, nuevoEstado, source: 'supabase' },
  });
  return actualizado;
}

export async function aprobarUsuario(userId: string): Promise<Usuario> {
  return actualizarEstadoVerificacion(userId, 'verificado');
}

export async function suspenderUsuario(userId: string): Promise<Usuario> {
  return actualizarEstadoVerificacion(userId, 'suspendido');
}
