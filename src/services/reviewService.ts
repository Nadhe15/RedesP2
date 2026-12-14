// src/services/reviewService.ts
/**
 * Servicio de Reseñas y Valoraciones Post-Actividad (US-06) — ATRIL v5.0
 * Endurecido (SEG-02, SEG-05, ROB-02, ROB-03):
 * - Elimina el "Espejo de Nube" en `movimientos_escrow` (cierra inyección y borrado ajeno).
 * - Protege la identidad de menores (LOPNNA) en reseñas públicas con `formatearNombrePublicoResena`.
 * - Filtra consultas batch con `.in('profesor_id', ids)` en vez de descargar toda la tabla.
 * - Propaga errores reales de Supabase/RLS en lugar de fallar abierto a memoria.
 */
import { supabase } from '../lib/supabase';
import {
  CrearResenaInput,
  ResenaProfesorRow,
  ResumenValoracionDocente,
} from '../types/atril.types';
import { createCorrelationId, logger } from '../lib/logger';
import { esIdentificadorSeguro, formatearNombrePublicoResena } from '../lib/validation';

const RESENAS_MEMORIA_CACHE = new Map<string, ResenaProfesorRow>();
const RESENA_LISTENERS = new Set<(profesorId: string) => void>();

function clavePar(alumnoId: string, profesorId: string): string {
  return `${alumnoId}::${profesorId}`;
}

function notificarCambioResenas(profesorId: string): void {
  RESENA_LISTENERS.forEach((cb) => {
    try {
      cb(profesorId);
    } catch {
      // Ignorar errores de listeners individuales
    }
  });
}

export function resetCacheResenasLocal(): void {
  RESENAS_MEMORIA_CACHE.clear();
  RESENA_LISTENERS.clear();
}

export function validarEntradaResena(input: CrearResenaInput): {
  esValido: boolean;
  error?: string;
} {
  const profesorId = (input.profesorId || '').trim();
  const alumnoId = (input.alumnoId || '').trim();
  const comentarioLimpio = (input.comentario || '').trim();

  if (!profesorId || !alumnoId) {
    return {
      esValido: false,
      error: 'Se requieren los identificadores del estudiante y del profesor para publicar la reseña.',
    };
  }

  if (profesorId === alumnoId) {
    return {
      esValido: false,
      error: 'Un profesor no puede calificarse a sí mismo.',
    };
  }

  if (
    typeof input.calificacion !== 'number' ||
    !Number.isInteger(input.calificacion) ||
    input.calificacion < 1 ||
    input.calificacion > 5
  ) {
    return {
      esValido: false,
      error: 'La calificación debe ser un número entero entre 1 y 5 estrellas.',
    };
  }

  if (comentarioLimpio.length < 5) {
    return {
      esValido: false,
      error: 'Escribe un comentario de al menos 5 caracteres sobre tu clase.',
    };
  }

  if (comentarioLimpio.length > 500) {
    return {
      esValido: false,
      error: 'El comentario no puede superar los 500 caracteres.',
    };
  }

  return { esValido: true };
}

export function calcularResumenValoracion(
  profesorId: string,
  resenas: ResenaProfesorRow[]
): ResumenValoracionDocente {
  const distribucion: Record<1 | 2 | 3 | 4 | 5, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
  };

  if (!resenas || resenas.length === 0) {
    return {
      profesor_id: profesorId,
      promedio: 0,
      totalResenas: 0,
      distribucion,
    };
  }

  let suma = 0;
  for (const r of resenas) {
    const estrellas = Math.min(5, Math.max(1, Math.round(Number(r.calificacion) || 0))) as
      | 1
      | 2
      | 3
      | 4
      | 5;
    distribucion[estrellas] += 1;
    suma += estrellas;
  }

  const promedio = Math.round((suma / resenas.length) * 10) / 10;

  return {
    profesor_id: profesorId,
    promedio,
    totalResenas: resenas.length,
    distribucion,
  };
}

function mapearFilaAResena(row: Record<string, unknown>): ResenaProfesorRow {
  const calif = Math.min(5, Math.max(1, Math.round(Number(row.calificacion) || 5)));
  return {
    id: String(row.id || `rev-${Date.now()}`),
    profesor_id: String(row.profesor_id || ''),
    alumno_id: String(row.alumno_id || ''),
    nombre_alumno: String(row.nombre_alumno || 'Estudiante Verificado'),
    area_catedra: String(row.area_catedra || 'Cátedra Musical'),
    calificacion: calif,
    comentario: String(row.comentario || '').trim(),
    created_at: String(row.created_at || new Date().toISOString()),
  };
}

/**
 * Publica o actualiza la reseña de un estudiante verificado hacia un docente.
 * SEG-05: Si el estudiante es menor de edad, enmascara su nombre completo antes de persistir.
 * ROB-02: Propaga errores reales de Supabase/RLS sin simular guardado exitoso.
 */
export async function crearOActualizarResena(
  input: CrearResenaInput
): Promise<ResenaProfesorRow> {
  const correlationId = createCorrelationId('rev');
  const startedAt = Date.now();

  const validacion = validarEntradaResena(input);
  if (!validacion.esValido) {
    const err = new Error(validacion.error);
    logger.warn({
      flow: 'teacher_reviews',
      action: 'crear_o_actualizar_resena',
      correlationId,
      actorRole: 'estudiante',
      status: 'denied',
      durationMs: Date.now() - startedAt,
      error: err,
      errorCode: 'REVIEW_VALIDATION_FAILED',
    });
    throw err;
  }

  const profesorId = input.profesorId.trim();
  const alumnoId = input.alumnoId.trim();
  const nombreAlumno = formatearNombrePublicoResena(input.nombreAlumno, input.esMenorAlumno);
  const areaCatedra = input.areaCatedra.trim() || 'Cátedra Musical';
  const comentario = input.comentario.trim();
  const calificacion = input.calificacion;
  const ahoraIso = new Date().toISOString();

  const { data, error } = await supabase
    .from('resenas_profesores')
    .upsert(
      [
        {
          profesor_id: profesorId,
          alumno_id: alumnoId,
          nombre_alumno: nombreAlumno,
          area_catedra: areaCatedra,
          calificacion,
          comentario,
          updated_at: ahoraIso,
        },
      ],
      { onConflict: 'alumno_id,profesor_id' }
    )
    .select('*')
    .single();

  if (error || !data) {
    const err = new Error(
      'No se pudo publicar tu reseña en Supabase. Verifica que tu cuenta esté verificada e intenta de nuevo.'
    );
    logger.error({
      flow: 'teacher_reviews',
      action: 'crear_o_actualizar_resena',
      correlationId,
      actorRole: 'estudiante',
      status: 'error',
      durationMs: Date.now() - startedAt,
      metadata: { profesorId, calificacion, areaCatedra },
      error: error || err,
      errorCode: 'REVIEW_PERSIST_FAILED',
    });
    throw err;
  }

  const guardada = mapearFilaAResena(data as Record<string, unknown>);
  RESENAS_MEMORIA_CACHE.set(clavePar(alumnoId, profesorId), guardada);
  notificarCambioResenas(profesorId);

  logger.info({
    flow: 'teacher_reviews',
    action: 'crear_o_actualizar_resena',
    correlationId,
    actorRole: 'estudiante',
    status: 'ok',
    durationMs: Date.now() - startedAt,
    metadata: { profesorId, calificacion, areaCatedra, source: 'supabase' },
  });
  return guardada;
}

/**
 * Obtiene las reseñas visibles de un profesor ordenadas de la más reciente a la más antigua (con paginación).
 */
export async function listarResenasDocente(
  profesorId: string,
  limit = 50,
  offset = 0
): Promise<ResenaProfesorRow[]> {
  const idLimpio = (profesorId || '').trim();
  if (!idLimpio || !esIdentificadorSeguro(idLimpio)) return [];

  const tope = Math.min(100, Math.max(1, limit));
  const inicio = Math.max(0, offset);

  const { data, error } = await supabase
    .from('resenas_profesores')
    .select('*')
    .eq('profesor_id', idLimpio)
    .order('created_at', { ascending: false })
    .range(inicio, inicio + tope - 1);

  if (error) {
    throw new Error('No se pudieron cargar las reseñas del profesor. Intenta nuevamente.');
  }

  return ((data ?? []) as Record<string, unknown>[]).map((row) => {
    const r = mapearFilaAResena(row);
    RESENAS_MEMORIA_CACHE.set(clavePar(r.alumno_id, r.profesor_id), r);
    return r;
  });
}

/**
 * Obtiene el resumen de valoración para múltiples docentes filtrando en BD con `.in()` (ROB-03).
 */
export async function obtenerResumenValoracionesMultiples(
  profesorIds: string[]
): Promise<Record<string, ResumenValoracionDocente>> {
  const idsLimpios = Array.from(
    new Set(profesorIds.map((id) => id.trim()).filter((id) => esIdentificadorSeguro(id)))
  );
  const mapaSalida: Record<string, ResumenValoracionDocente> = {};

  if (idsLimpios.length === 0) return mapaSalida;

  const agrupadas = new Map<string, ResenaProfesorRow[]>();
  for (const id of idsLimpios) {
    agrupadas.set(id, []);
  }

  try {
    const { data, error } = await supabase
      .from('resenas_profesores')
      .select('id, profesor_id, alumno_id, calificacion, created_at')
      .in('profesor_id', idsLimpios)
      .order('created_at', { ascending: false });

    if (!error && Array.isArray(data)) {
      for (const row of data as Record<string, unknown>[]) {
        const r = mapearFilaAResena(row);
        const lista = agrupadas.get(r.profesor_id);
        if (lista) lista.push(r);
      }
    }
  } catch {
    // Si falla la red en badges secundarios del catálogo, devolver resúmenes en 0 sin romper la lista
  }

  for (const id of idsLimpios) {
    mapaSalida[id] = calcularResumenValoracion(id, agrupadas.get(id) ?? []);
  }

  return mapaSalida;
}

export function suscribirResenasDocente(
  profesorId: string,
  onChange: () => void
): () => void {
  const idLimpio = (profesorId || '').trim();
  if (!idLimpio || !esIdentificadorSeguro(idLimpio)) return () => {};

  const localCb = (changedProfId: string) => {
    if (changedProfId === idLimpio) onChange();
  };
  RESENA_LISTENERS.add(localCb);

  const canal = supabase
    .channel(`resenas-docente-${idLimpio}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'resenas_profesores',
        filter: `profesor_id=eq.${idLimpio}`,
      },
      () => onChange()
    )
    .subscribe();

  return () => {
    RESENA_LISTENERS.delete(localCb);
    try {
      supabase.removeChannel(canal);
    } catch {
      // Ignorar limpieza en entorno de pruebas
    }
  };
}
