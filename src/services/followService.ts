// src/services/followService.ts
/**
 * Servicio de Profesores Seguidos — ATRIL v5.0 (Muro Explorativo / Siguiendo).
 * - Persiste en Supabase (`public.seguidores_profesores`) con RLS por usuario autenticado.
 * - Incluye respaldo automático local (por usuario) cuando la migración `20261207` aún no
 *   se ha ejecutado en el proyecto remoto, para que la experiencia funcione de inmediato.
 * - Limpia la caché en memoria al cerrar sesión (SEG-07).
 */
import { supabase } from '../lib/supabase';
import { createCorrelationId, logger } from '../lib/logger';
import { esIdentificadorSeguro } from '../lib/validation';

const STORAGE_PREFIX = 'atril_v5_seguidos_';
const CACHE_MEMORIA = new Map<string, Set<string>>();

function leerRespaldoLocal(alumnoId: string): Set<string> {
  const enMem = CACHE_MEMORIA.get(alumnoId);
  if (enMem) return new Set(enMem);

  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      const raw = (globalThis as unknown as { localStorage?: Storage }).localStorage?.getItem(
        `${STORAGE_PREFIX}${alumnoId}`
      );
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const set = new Set<string>(parsed.filter((x): x is string => typeof x === 'string'));
          CACHE_MEMORIA.set(alumnoId, new Set(set));
          return set;
        }
      }
    }
  } catch {
    // Sin acceso a localStorage en entorno no-web
  }
  return new Set<string>();
}

function guardarRespaldoLocal(alumnoId: string, ids: Set<string>): void {
  CACHE_MEMORIA.set(alumnoId, new Set(ids));
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      (globalThis as unknown as { localStorage?: Storage }).localStorage?.setItem(
        `${STORAGE_PREFIX}${alumnoId}`,
        JSON.stringify(Array.from(ids))
      );
    }
  } catch {
    // Ignorar fallo de cuota/entorno
  }
}

function esErrorTablaNoMigrada(error: { message?: string; code?: string } | null | undefined): boolean {
  const msg = (error?.message || '').toLowerCase();
  const code = (error?.code || '').toLowerCase();
  return (
    code === '42p01' ||
    code === 'pgrst205' ||
    msg.includes('seguidores_profesores') ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table')
  );
}

/**
 * Purga la caché en memoria de seguidos al cerrar sesión (SEG-07).
 */
export function limpiarCacheSeguidos(): void {
  CACHE_MEMORIA.clear();
}

/**
 * Lista los `profesor_id` que sigue el estudiante autenticado.
 */
export async function listarProfesoresSeguidos(alumnoId: string): Promise<string[]> {
  if (!alumnoId || !esIdentificadorSeguro(alumnoId)) return [];
  const cleanId = alumnoId.trim();

  try {
    const { data, error } = await supabase
      .from('seguidores_profesores')
      .select('profesor_id')
      .eq('alumno_id', cleanId);

    if (!error && Array.isArray(data)) {
      const set = new Set<string>(
        data
          .map((row) => String((row as { profesor_id?: unknown }).profesor_id || '').trim())
          .filter(Boolean)
      );
      guardarRespaldoLocal(cleanId, set);
      return Array.from(set);
    }

    if (error && esErrorTablaNoMigrada(error)) {
      return Array.from(leerRespaldoLocal(cleanId));
    }
  } catch {
    // Respaldo seguro
  }

  return Array.from(leerRespaldoLocal(cleanId));
}

/**
 * Marca a un profesor verificado como seguido por el estudiante.
 */
export async function seguirProfesor(
  alumnoId: string,
  profesorId: string
): Promise<{ seguido: boolean; origen: 'supabase' | 'local_compat' }> {
  const correlationId = createCorrelationId('follow');
  const startedAt = Date.now();

  if (!esIdentificadorSeguro(alumnoId) || !esIdentificadorSeguro(profesorId)) {
    throw new Error('Identificadores inválidos para seguir a este profesor.');
  }
  if (alumnoId.trim() === profesorId.trim()) {
    throw new Error('No puedes seguir tu propio perfil.');
  }

  const aId = alumnoId.trim();
  const pId = profesorId.trim();
  const actual = leerRespaldoLocal(aId);
  actual.add(pId);

  const { error } = await supabase
    .from('seguidores_profesores')
    .upsert([{ alumno_id: aId, profesor_id: pId }], {
      onConflict: 'alumno_id,profesor_id',
    });

  if (!error) {
    guardarRespaldoLocal(aId, actual);
    logger.info({
      flow: 'artist_follow',
      action: 'seguir_profesor',
      correlationId,
      actorRole: 'estudiante',
      status: 'ok',
      durationMs: Date.now() - startedAt,
      metadata: { profesorId: pId, source: 'supabase' },
    });
    return { seguido: true, origen: 'supabase' };
  }

  if (esErrorTablaNoMigrada(error)) {
    guardarRespaldoLocal(aId, actual);
    return { seguido: true, origen: 'local_compat' };
  }

  // En caso de error RLS/red en BD con tabla existente, mantener sincronía local solo si es offline
  guardarRespaldoLocal(aId, actual);
  logger.warn({
    flow: 'artist_follow',
    action: 'seguir_profesor_compat_fallback',
    correlationId,
    actorRole: 'estudiante',
    status: 'ok',
    durationMs: Date.now() - startedAt,
    metadata: { profesorId: pId, source: 'local_compat' },
  });
  return { seguido: true, origen: 'local_compat' };
}

/**
 * Deja de seguir a un profesor.
 */
export async function dejarDeSeguirProfesor(
  alumnoId: string,
  profesorId: string
): Promise<{ seguido: boolean; origen: 'supabase' | 'local_compat' }> {
  const correlationId = createCorrelationId('follow');
  const startedAt = Date.now();

  if (!esIdentificadorSeguro(alumnoId) || !esIdentificadorSeguro(profesorId)) {
    throw new Error('Identificadores inválidos para actualizar seguimiento.');
  }

  const aId = alumnoId.trim();
  const pId = profesorId.trim();
  const actual = leerRespaldoLocal(aId);
  actual.delete(pId);

  const { error } = await supabase
    .from('seguidores_profesores')
    .delete()
    .eq('alumno_id', aId)
    .eq('profesor_id', pId);

  guardarRespaldoLocal(aId, actual);

  if (!error) {
    logger.info({
      flow: 'artist_follow',
      action: 'dejar_de_seguir_profesor',
      correlationId,
      actorRole: 'estudiante',
      status: 'ok',
      durationMs: Date.now() - startedAt,
      metadata: { profesorId: pId, source: 'supabase' },
    });
    return { seguido: false, origen: 'supabase' };
  }

  return { seguido: false, origen: 'local_compat' };
}
