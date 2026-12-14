// src/services/chatService.ts
/**
 * Servicio de Mensajería Interna — ATRIL v5.0 (Endurecido: SEG-05, SEG-06, ROB-01, ROB-02, ROB-04)
 * - Valida identificadores antes de construir filtros PostgREST `.or(...)` (SEG-06).
 * - Limita longitud máxima del mensaje y propaga errores reales de Supabase/RLS (ROB-02).
 * - Resuelve colisiones `UNIQUE(alumno_id, profesor_id)` re-consultando la sala existente (ROB-04).
 * - Expone `limpiarCacheChat()` invocada en `signOut()` (ROB-01).
 */
import { supabase } from '../lib/supabase';
import { ConversacionRow, MensajeRow } from '../types/atril.types';
import { createCorrelationId, logger } from '../lib/logger';
import { esIdentificadorSeguro, MAX_CHAT_MESSAGE_LENGTH } from '../lib/validation';

const CONVERSACIONES_CACHE = new Map<string, ConversacionRow>();
const MENSAJES_POR_CONVERSACION_CACHE = new Map<string, MensajeRow[]>();
const LISTENERS_MEMORIA = new Map<string, Set<(mensaje: MensajeRow) => void>>();

export function limpiarCacheChat(): void {
  CONVERSACIONES_CACHE.clear();
  MENSAJES_POR_CONVERSACION_CACHE.clear();
  LISTENERS_MEMORIA.clear();
}

function notificarListenersLocales(conversacionId: string, mensaje: MensajeRow): void {
  const conjunto = LISTENERS_MEMORIA.get(conversacionId);
  if (!conjunto) return;
  conjunto.forEach((cb) => {
    try {
      cb(mensaje);
    } catch {
      // Ignorar errores en listener individual
    }
  });
}

function guardarMensajeEnCache(mensaje: MensajeRow): void {
  const lista = MENSAJES_POR_CONVERSACION_CACHE.get(mensaje.conversacion_id) ?? [];
  const yaExiste = lista.some((m) => m.id === mensaje.id);
  if (!yaExiste) {
    const nuevaLista = [...lista, mensaje].sort((a, b) =>
      a.created_at.localeCompare(b.created_at)
    );
    MENSAJES_POR_CONVERSACION_CACHE.set(mensaje.conversacion_id, nuevaLista);
  }

  const conv = CONVERSACIONES_CACHE.get(mensaje.conversacion_id);
  if (conv) {
    CONVERSACIONES_CACHE.set(mensaje.conversacion_id, {
      ...conv,
      ultimo_mensaje: mensaje.contenido,
      updated_at: mensaje.created_at,
    });
  }
}

export interface MetaNombresConversacion {
  nombreAlumno?: string;
  nombreProfesor?: string;
}

/**
 * Obtiene o crea la conversación única entre `alumnoId` y `profesorId`.
 * ROB-04: Ante colisión concurrente `UNIQUE`, re-consulta la fila existente en lugar de crear un ID falso.
 */
export async function obtenerOCrearConversacion(
  alumnoId: string,
  profesorId: string,
  areaInteres?: string,
  metaNombres?: MetaNombresConversacion
): Promise<ConversacionRow> {
  if (!alumnoId || !profesorId) {
    throw new Error('Se requieren alumnoId y profesorId para iniciar una conversación.');
  }
  if (!esIdentificadorSeguro(alumnoId) || !esIdentificadorSeguro(profesorId)) {
    throw new Error('Identificadores de participantes inválidos para iniciar el chat.');
  }

  const areaLimpia = areaInteres?.trim() || 'Cátedra Musical Fundaoboe';

  const { data: existente, error: selectErr } = await supabase
    .from('conversaciones')
    .select('*')
    .eq('alumno_id', alumnoId)
    .eq('profesor_id', profesorId)
    .maybeSingle();

  if (selectErr) {
    throw new Error('No se pudo consultar tus conversaciones en Supabase. Intenta nuevamente.');
  }

  if (existente) {
    const fila = existente as ConversacionRow;
    const enriquecida: ConversacionRow = {
      ...fila,
      area_interes: fila.area_interes || areaLimpia,
      nombre_alumno: metaNombres?.nombreAlumno ?? fila.nombre_alumno,
      nombre_profesor: metaNombres?.nombreProfesor ?? fila.nombre_profesor,
    };
    CONVERSACIONES_CACHE.set(enriquecida.id, enriquecida);
    return enriquecida;
  }

  const { data: creada, error: insertErr } = await supabase
    .from('conversaciones')
    .insert([
      {
        alumno_id: alumnoId,
        profesor_id: profesorId,
        area_interes: areaLimpia,
      },
    ])
    .select('*')
    .single();

  if (!insertErr && creada) {
    const fila = creada as ConversacionRow;
    const enriquecida: ConversacionRow = {
      ...fila,
      nombre_alumno: metaNombres?.nombreAlumno,
      nombre_profesor: metaNombres?.nombreProfesor,
    };
    CONVERSACIONES_CACHE.set(enriquecida.id, enriquecida);
    return enriquecida;
  }

  // ROB-04: Si hubo colisión concurrente UNIQUE(alumno_id, profesor_id), re-leer la sala creada
  const errMsg = (insertErr?.message || '').toLowerCase();
  const errCode = (insertErr as { code?: string } | null)?.code || '';
  if (errCode === '23505' || errMsg.includes('unique') || errMsg.includes('duplicate')) {
    const { data: reconsulta } = await supabase
      .from('conversaciones')
      .select('*')
      .eq('alumno_id', alumnoId)
      .eq('profesor_id', profesorId)
      .maybeSingle();
    if (reconsulta) {
      const fila = reconsulta as ConversacionRow;
      const enriquecida: ConversacionRow = {
        ...fila,
        nombre_alumno: metaNombres?.nombreAlumno ?? fila.nombre_alumno,
        nombre_profesor: metaNombres?.nombreProfesor ?? fila.nombre_profesor,
      };
      CONVERSACIONES_CACHE.set(enriquecida.id, enriquecida);
      return enriquecida;
    }
  }

  if (
    errCode === '23503' ||
    errMsg.includes('foreign key') ||
    errMsg.includes('conversaciones_profesor_id_fkey')
  ) {
    throw new Error(
      'Este perfil es de demostración y no tiene una cuenta docente real en Supabase. Registra y aprueba un profesor real para iniciar chat en vivo.'
    );
  }

  if (errCode === '42501' || errMsg.includes('row-level security')) {
    throw new Error(
      'Permiso denegado al iniciar el chat. Verifica que tu cuenta esté aprobada y tu sesión activa.'
    );
  }

  throw new Error(
    'No se pudo iniciar la conversación en este momento. Verifica tu conexión e intenta de nuevo.'
  );
}

/**
 * Lista las conversaciones donde el usuario participa (con validación anti-inyección en `.or()` y paginación).
 */
export async function listarConversacionesUsuario(
  userId: string,
  limit = 50
): Promise<ConversacionRow[]> {
  if (!userId || !esIdentificadorSeguro(userId)) return [];

  const tope = Math.min(100, Math.max(1, limit));
  const { data, error } = await supabase
    .from('conversaciones')
    .select('*')
    .or(`alumno_id.eq.${userId},profesor_id.eq.${userId}`)
    .order('updated_at', { ascending: false })
    .range(0, tope - 1);

  if (error) {
    throw new Error('No se pudo cargar tu bandeja de mensajes. Intenta nuevamente.');
  }

  const remotas = ((data ?? []) as ConversacionRow[]).map((c) => {
    const previa = CONVERSACIONES_CACHE.get(c.id);
    const combinada: ConversacionRow = {
      ...c,
      nombre_alumno: c.nombre_alumno ?? previa?.nombre_alumno,
      nombre_profesor: c.nombre_profesor ?? previa?.nombre_profesor,
      ultimo_mensaje: c.ultimo_mensaje ?? previa?.ultimo_mensaje,
    };
    CONVERSACIONES_CACHE.set(combinada.id, combinada);
    return combinada;
  });

  return remotas;
}

/**
 * Obtiene el historial de mensajes ordenado cronológicamente (con límite de seguridad).
 */
export async function obtenerMensajes(
  conversacionId: string,
  limit = 200
): Promise<MensajeRow[]> {
  if (!conversacionId || !esIdentificadorSeguro(conversacionId)) return [];

  const tope = Math.min(500, Math.max(1, limit));
  const { data, error } = await supabase
    .from('mensajes')
    .select('*')
    .eq('conversacion_id', conversacionId)
    .order('created_at', { ascending: true })
    .range(0, tope - 1);

  if (error) {
    throw new Error('No se pudo cargar el historial de mensajes. Intenta nuevamente.');
  }

  const mensajes = (data ?? []) as MensajeRow[];
  MENSAJES_POR_CONVERSACION_CACHE.set(conversacionId, mensajes);
  return mensajes;
}

/**
 * Envía un mensaje dentro de una conversación activa.
 * ROB-02: Nunca oculta un fallo de Supabase ni simula envío exitoso en caché.
 */
export async function enviarMensaje(
  conversacionId: string,
  remitenteId: string,
  contenido: string,
  nombreRemitente?: string
): Promise<MensajeRow> {
  const correlationId = createCorrelationId('chat');
  const startedAt = Date.now();
  const textoLimpio = (contenido || '').trim();

  if (!conversacionId || !remitenteId || !textoLimpio) {
    const err = new Error(
      'La conversación, el remitente y el contenido del mensaje son obligatorios.'
    );
    logger.warn({
      flow: 'direct_chat',
      action: 'enviar_mensaje',
      correlationId,
      status: 'denied',
      durationMs: Date.now() - startedAt,
      error: err,
      errorCode: 'CHAT_EMPTY_PAYLOAD',
    });
    throw err;
  }

  if (textoLimpio.length > MAX_CHAT_MESSAGE_LENGTH) {
    throw new Error(`El mensaje no puede superar los ${MAX_CHAT_MESSAGE_LENGTH} caracteres.`);
  }

  const { data, error } = await supabase
    .from('mensajes')
    .insert([
      {
        conversacion_id: conversacionId,
        remitente_id: remitenteId,
        contenido: textoLimpio,
        leido: false,
      },
    ])
    .select('*')
    .single();

  if (error || !data) {
    const err = new Error(
      'No se pudo enviar el mensaje. Verifica tu conexión y que tu cuenta siga verificada.'
    );
    logger.error({
      flow: 'direct_chat',
      action: 'enviar_mensaje',
      correlationId,
      status: 'error',
      durationMs: Date.now() - startedAt,
      metadata: { conversacionId, messageLength: textoLimpio.length },
      error: error || err,
      errorCode: 'CHAT_SEND_FAILED',
    });
    throw err;
  }

  const msgRemoto: MensajeRow = {
    ...(data as MensajeRow),
    nombre_remitente: nombreRemitente,
  };
  guardarMensajeEnCache(msgRemoto);
  notificarListenersLocales(conversacionId, msgRemoto);

  logger.info({
    flow: 'direct_chat',
    action: 'enviar_mensaje',
    correlationId,
    status: 'ok',
    durationMs: Date.now() - startedAt,
    metadata: {
      conversacionId,
      messageLength: textoLimpio.length,
      source: 'supabase',
    },
  });
  return msgRemoto;
}

export function suscribirMensajesConversacion(
  conversacionId: string,
  onNuevoMensaje: (mensaje: MensajeRow) => void
): () => void {
  if (!conversacionId || !esIdentificadorSeguro(conversacionId)) {
    return () => {};
  }

  const listenersActuales =
    LISTENERS_MEMORIA.get(conversacionId) ?? new Set<(mensaje: MensajeRow) => void>();
  listenersActuales.add(onNuevoMensaje);
  LISTENERS_MEMORIA.set(conversacionId, listenersActuales);

  const channel = supabase
    .channel(`mensajes-conv-${conversacionId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'mensajes',
        filter: `conversacion_id=eq.${conversacionId}`,
      },
      (payload) => {
        if (payload?.new) {
          const nuevo = payload.new as MensajeRow;
          guardarMensajeEnCache(nuevo);
          onNuevoMensaje(nuevo);
        }
      }
    )
    .subscribe();

  return () => {
    const setLocal = LISTENERS_MEMORIA.get(conversacionId);
    if (setLocal) {
      setLocal.delete(onNuevoMensaje);
      if (setLocal.size === 0) {
        LISTENERS_MEMORIA.delete(conversacionId);
      }
    }
    try {
      supabase.removeChannel(channel);
    } catch {
      // Ignorar error al remover canal en desconexión
    }
  };
}
