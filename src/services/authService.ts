// src/services/authService.ts
/**
 * Servicio de Autenticación Unificado — ATRIL v5.0 (Endurecido: SEG-01, SEG-02, SEG-04, SEG-06, ROB-01)
 * - Validación de negocio (email, clave >= 8, LOPNNA) también en el servicio.
 * - Elimina el bypass de sesión sin JWT (`email_not_confirmed`) y los UUIDs sintéticos.
 * - Elimina el "Espejo de Nube" en `movimientos_escrow` y la auto-promoción a admin.
 * - PostgreSQL (`public.usuarios`) es la única fuente de verdad para `rol` y `estado_verificacion`.
 * - `signOut()` purga todas las cachés locales en memoria (admin, chat, reseñas).
 */
import { supabase } from '../lib/supabase';
import {
  EstadoVerificacion,
  RolAtril,
  RolV5,
  TipoEstudiante,
  Usuario,
} from '../types/atril.types';
import {
  limpiarCacheAdmin,
  normalizarEstadoVerificacion,
  normalizarRolV5,
  sincronizarUsuarioEnCacheAdmin,
} from './adminService';
import { limpiarCacheChat } from './chatService';
import { resetCacheResenasLocal } from './reviewService';
import { limpiarCacheSeguidos } from './followService';
import { createCorrelationId, logger } from '../lib/logger';
import {
  MIN_PASSWORD_LENGTH,
  validarFormularioAuthV5,
  validarFortalezaContrasena,
} from '../lib/validation';

export type { TipoEstudiante };

export interface PerfilUsuarioAtril extends Usuario {
  rol_v5: RolV5;
  estado_verificacion: EstadoVerificacion;
  tipo_estudiante?: TipoEstudiante | null;
}

export interface RegistroUnificadoV5Input {
  nombreCompleto: string;
  cedula: string;
  telefono: string;
  email: string;
  password: string;
  rol: 'estudiante' | 'docente';
  esMenor?: boolean;
  tipoEstudiante?: TipoEstudiante;
  nombreRepresentante?: string;
  cedulaRepresentante?: string;
  areaDocente?: string;
  aceptoTerminos?: boolean;
}

export interface SignUpStudentInput {
  email: string;
  password: string;
  nombreCompleto: string;
  tipoEstudiante: TipoEstudiante;
  cedula?: string;
  telefono?: string;
  esMenor?: boolean;
  nombreRepresentante?: string;
  cedulaRepresentante?: string;
}

export interface RegistroUsuarioInput {
  email: string;
  password: string;
  rol: RolAtril;
  cedula_identidad: string;
  nombre_completo: string;
  telefono: string;
}

/**
 * Construye `PerfilUsuarioAtril` priorizando SIEMPRE el registro real de PostgreSQL (`base`).
 * ROB-01: Nunca deja que una caché vieja anule un estado `suspendido` o `pendiente` de BD.
 */
function construirPerfilDesdeFuenteBD(
  base: Partial<Usuario> & { id: string; email: string },
  metaFallback?: Record<string, unknown>
): PerfilUsuarioAtril {
  const meta = metaFallback ?? {};
  const rolRaw = (base.rol as string | undefined) || (meta.rol as string | undefined) || 'estudiante';
  const rolV5 = normalizarRolV5(base.rol_v5 || base.rol || rolRaw);

  const estadoRaw =
    base.estado_verificacion ?? (meta.estado_verificacion as string | undefined) ?? 'pendiente';
  const estadoVerificacion = normalizarEstadoVerificacion(estadoRaw);

  const esMenor =
    typeof base.es_menor === 'boolean'
      ? base.es_menor
      : typeof meta.es_menor === 'boolean'
      ? meta.es_menor
      : base.tipo_estudiante === 'apoderado' || meta.tipo_estudiante === 'apoderado';

  const tipoEstudiante: TipoEstudiante | null =
    rolV5 === 'estudiante'
      ? base.tipo_estudiante ??
        (meta.tipo_estudiante as TipoEstudiante | undefined) ??
        (esMenor ? 'apoderado' : 'estudiante_adulto')
      : null;

  const perfil: PerfilUsuarioAtril = {
    id: base.id,
    email: base.email,
    rol: (base.rol as RolAtril) || rolV5,
    rol_v5: rolV5,
    estado_verificacion: estadoVerificacion,
    tipo_estudiante: tipoEstudiante,
    cedula_identidad:
      base.cedula_identidad || (meta.cedula_identidad as string | undefined) || '',
    nombre_completo:
      base.nombre_completo || (meta.nombre_completo as string | undefined) || 'Usuario ATRIL',
    telefono: base.telefono ?? (meta.telefono as string | undefined) ?? null,
    es_menor: esMenor,
    nombre_representante:
      base.nombre_representante ?? (meta.nombre_representante as string | null | undefined) ?? null,
    cedula_representante:
      base.cedula_representante ?? (meta.cedula_representante as string | null | undefined) ?? null,
    area_docente: base.area_docente ?? (meta.area_docente as string | null | undefined) ?? null,
    created_at: base.created_at ?? new Date().toISOString(),
  };

  sincronizarUsuarioEnCacheAdmin(perfil);
  return perfil;
}

/**
 * Registro Unificado v5.0 (Estudiante adulto, Menor LOPNNA o Docente).
 * Valida reglas en el servicio antes de invocar Supabase Auth (SEG-06).
 */
export async function registrarUsuarioUnificado(
  input: RegistroUnificadoV5Input
): Promise<PerfilUsuarioAtril> {
  const correlationId = createCorrelationId('auth');
  const startedAt = Date.now();
  const emailLimpio = (input.email || '').trim().toLowerCase();
  const nombreLimpio = (input.nombreCompleto || '').trim();
  const cedulaLimpia = (input.cedula || '').trim();
  const telefonoLimpio = (input.telefono || '').trim();
  const rolElegido: 'estudiante' | 'docente' =
    input.rol === 'docente' ? 'docente' : 'estudiante';

  const esMenor =
    rolElegido === 'estudiante' &&
    Boolean(input.esMenor || input.tipoEstudiante === 'apoderado');

  const areaDocente =
    rolElegido === 'docente' ? (input.areaDocente || '').trim() || 'Oboe Sinfónico' : null;

  const validacion = validarFormularioAuthV5({
    modoAuth: 'registro',
    rolRegistro: rolElegido,
    esMenorEdad: esMenor,
    nombreCompleto: nombreLimpio,
    cedula: cedulaLimpia,
    telefono: telefonoLimpio,
    email: emailLimpio,
    password: input.password || '',
    areaDocente: areaDocente ?? undefined,
    nombreRepresentante: input.nombreRepresentante,
    cedulaRepresentante: input.cedulaRepresentante,
    aceptoTerminos: input.aceptoTerminos,
  });

  if (!validacion.esValido) {
    const primerError = Object.values(validacion.errores)[0] || 'Datos de registro inválidos.';
    const err = new Error(primerError);
    logger.warn({
      flow: 'auth_signup',
      action: 'registrar_usuario_unificado',
      correlationId,
      actorRole: rolElegido,
      status: 'denied',
      durationMs: Date.now() - startedAt,
      metadata: { esMenor },
      error: err,
      errorCode: 'AUTH_VALIDATION_FAILED',
    });
    throw err;
  }

  const tipoEstudiante: TipoEstudiante | null =
    rolElegido === 'estudiante'
      ? esMenor
        ? 'apoderado'
        : input.tipoEstudiante ?? 'estudiante_adulto'
      : null;

  const nombreRepresentante = esMenor ? input.nombreRepresentante?.trim() || null : null;
  const cedulaRepresentante = esMenor ? input.cedulaRepresentante?.trim() || null : null;
  const estadoInicial: EstadoVerificacion = 'pendiente';

  const { data: authData, error: signUpError } = await supabase.auth.signUp({
    email: emailLimpio,
    password: input.password,
    options: {
      data: {
        nombre_completo: nombreLimpio,
        rol: rolElegido,
        rol_v5: rolElegido,
        estado_verificacion: estadoInicial,
        tipo_estudiante: tipoEstudiante,
        cedula_identidad: cedulaLimpia,
        telefono: telefonoLimpio,
        es_menor: esMenor,
        nombre_representante: nombreRepresentante,
        cedula_representante: cedulaRepresentante,
        area_docente: areaDocente,
      },
    },
  });

  if (signUpError || !authData?.user) {
    const msgRaw = (signUpError?.message || '').toLowerCase();
    const mensajeSeguro =
      msgRaw.includes('rate limit')
        ? 'Se alcanzó el límite temporal de envíos de correo de verificación. Espera unos minutos e intenta de nuevo.'
        : msgRaw.includes('already registered')
        ? 'Ya existe una cuenta registrada con este correo electrónico.'
        : 'No se pudo completar el registro. Verifica tus datos e intenta nuevamente.';
    const err = new Error(mensajeSeguro);
    logger.error({
      flow: 'auth_signup',
      action: 'registrar_usuario_unificado',
      correlationId,
      actorRole: rolElegido,
      status: 'error',
      durationMs: Date.now() - startedAt,
      metadata: { esMenor },
      error: signUpError || err,
      errorCode: 'AUTH_SIGNUP_FAILED',
    });
    throw err;
  }

  const userId = authData.user.id;

  const { data: perfilData, error: perfilError } = await supabase
    .from('usuarios')
    .upsert(
      [
        {
          id: userId,
          email: emailLimpio,
          nombre_completo: nombreLimpio,
          rol: rolElegido,
          estado_verificacion: estadoInicial,
          tipo_estudiante: tipoEstudiante,
          cedula_identidad: cedulaLimpia || null,
          telefono: telefonoLimpio || null,
          es_menor: esMenor,
          nombre_representante: nombreRepresentante,
          cedula_representante: cedulaRepresentante,
          area_docente: areaDocente,
        },
      ],
      { onConflict: 'id' }
    )
    .select('*')
    .single();

  if (!perfilError && perfilData) {
    logger.info({
      flow: 'auth_signup',
      action: 'registrar_usuario_unificado',
      correlationId,
      actorRole: rolElegido,
      status: 'ok',
      durationMs: Date.now() - startedAt,
      metadata: { userId, esMenor, estadoInicial },
    });
    return construirPerfilDesdeFuenteBD(
      {
        ...(perfilData as Partial<Usuario>),
        id: userId,
        email: emailLimpio,
      },
      authData.user.user_metadata
    );
  }

  logger.warn({
    flow: 'auth_signup',
    action: 'registrar_usuario_unificado_pending_sync',
    correlationId,
    actorRole: rolElegido,
    status: 'ok',
    durationMs: Date.now() - startedAt,
    metadata: { userId, esMenor, estadoInicial },
  });

  return construirPerfilDesdeFuenteBD(
    {
      id: userId,
      email: emailLimpio,
      nombre_completo: nombreLimpio,
      rol: rolElegido,
      rol_v5: rolElegido,
      estado_verificacion: estadoInicial,
      tipo_estudiante: tipoEstudiante,
      cedula_identidad: cedulaLimpia,
      telefono: telefonoLimpio,
      es_menor: esMenor,
      nombre_representante: nombreRepresentante,
      cedula_representante: cedulaRepresentante,
      area_docente: areaDocente,
    },
    authData.user.user_metadata
  );
}

export const signUpUnified = registrarUsuarioUnificado;

/**
 * Inicio de sesión unificado (SEG-04 / ROB-01):
 * Soporta correo electrónico o documento de identidad (cédula V-/E- o pasaporte P-).
 * Requiere autenticación JWT válida en Supabase Auth y lee el estado autoritativo de `public.usuarios`.
 */
export async function iniciarSesionUnificado(
  identificador: string,
  password: string,
  opts?: { tipoIdentificador?: 'email' | 'documento' }
): Promise<PerfilUsuarioAtril> {
  const correlationId = createCorrelationId('auth');
  const startedAt = Date.now();
  const rawIdentificador = (identificador || '').trim();
  const esDocumento =
    opts?.tipoIdentificador === 'documento' ||
    (opts?.tipoIdentificador !== 'email' &&
      rawIdentificador.length > 0 &&
      !rawIdentificador.includes('@'));

  let emailLimpio = rawIdentificador.toLowerCase();

  if (esDocumento) {
    const pDocumento = rawIdentificador.replace(/\s+/g, '').toUpperCase();
    if (!pDocumento) {
      throw new Error(
        'Documento o contraseña incorrectos. Verifica tus datos e intenta de nuevo.'
      );
    }

    const { data: emailResuelto, error: rpcError } = await supabase.rpc(
      'resolver_correo_por_documento',
      { p_documento: pDocumento }
    );

    if (rpcError) {
      const errCode = (rpcError as { code?: string }).code || '';
      const errMsg = (rpcError.message || '').toLowerCase();
      if (
        errCode === '42883' ||
        errMsg.includes('could not find the function') ||
        errMsg.includes('function')
      ) {
        logger.warn({
          flow: 'auth_login',
          action: 'resolver_correo_por_documento',
          correlationId,
          status: 'error',
          durationMs: Date.now() - startedAt,
          error: rpcError,
          errorCode: 'AUTH_DOC_RPC_MISSING',
        });
        throw new Error(
          'El acceso por cédula o pasaporte requiere aplicar la migración 20261208 en Supabase. Mientras tanto, ingresa con tu correo electrónico.'
        );
      }

      if (errMsg.includes('fetch') || errMsg.includes('network')) {
        throw new Error(
          'No se pudo conectar con Supabase. Verifica tu conexión o las variables reales del archivo .env.'
        );
      }

      throw new Error(
        'Documento o contraseña incorrectos. Verifica tus datos e intenta de nuevo.'
      );
    }

    if (typeof emailResuelto !== 'string' || !emailResuelto.trim()) {
      logger.warn({
        flow: 'auth_login',
        action: 'iniciar_sesion_documento_no_encontrado',
        correlationId,
        status: 'denied',
        durationMs: Date.now() - startedAt,
        errorCode: 'AUTH_INVALID_CREDENTIALS',
      });
      throw new Error(
        'Documento o contraseña incorrectos. Verifica tus datos e intenta de nuevo.'
      );
    }

    emailLimpio = emailResuelto.trim().toLowerCase();
  }

  const { data: signInData, error: signInError } =
    await supabase.auth.signInWithPassword({
      email: emailLimpio,
      password,
    });

  if (signInError || !signInData?.user) {
    const msgLower = (signInError?.message || '').toLowerCase();
    const codeError = (signInError as { code?: string } | null)?.code || '';
    const mensajeSeguro =
      msgLower.includes('email not confirmed') || codeError === 'email_not_confirmed'
        ? 'Debes confirmar tu correo electrónico antes de iniciar sesión. Revisa tu bandeja de entrada.'
        : msgLower.includes('fetch') || msgLower.includes('network')
        ? 'No se pudo conectar con Supabase. Verifica tu conexión o las variables reales del archivo .env.'
        : esDocumento
        ? 'Documento o contraseña incorrectos. Verifica tus datos e intenta de nuevo.'
        : 'Correo o contraseña incorrectos. Verifica tus datos e intenta de nuevo.';
    const err = new Error(mensajeSeguro);
    logger.warn({
      flow: 'auth_login',
      action: 'iniciar_sesion_unificado',
      correlationId,
      status: 'denied',
      durationMs: Date.now() - startedAt,
      error: signInError || err,
      errorCode: 'AUTH_INVALID_CREDENTIALS',
    });
    throw err;
  }

  const user = signInData.user;
  const meta = (user.user_metadata || {}) as Record<string, unknown>;

  const { data: usuarioData, error: queryError } = await supabase
    .from('usuarios')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (queryError) {
    logger.error({
      flow: 'auth_login',
      action: 'consultar_perfil_bd',
      correlationId,
      status: 'error',
      durationMs: Date.now() - startedAt,
      error: queryError,
      errorCode: 'AUTH_PROFILE_READ_FAILED',
    });
    throw new Error('No se pudo cargar tu perfil desde Supabase. Intenta nuevamente.');
  }

  const perfil = usuarioData
    ? construirPerfilDesdeFuenteBD(
        {
          ...(usuarioData as Partial<Usuario>),
          id: user.id,
          email: user.email || emailLimpio,
        },
        meta
      )
    : construirPerfilDesdeFuenteBD(
        {
          id: user.id,
          email: user.email || emailLimpio,
          estado_verificacion: 'pendiente',
        },
        meta
      );

  logger.info({
    flow: 'auth_login',
    action: 'iniciar_sesion_unificado',
    correlationId,
    actorRole: perfil.rol_v5,
    status: 'ok',
    durationMs: Date.now() - startedAt,
    metadata: {
      userId: perfil.id,
      estadoVerificacion: perfil.estado_verificacion,
    },
  });

  return perfil;
}

export const signInUnified = iniciarSesionUnificado;

/**
 * Consulta en tiempo real el estado de verificación directamente en `public.usuarios`.
 * ROB-01: El valor real en PostgreSQL siempre prevalece (nunca se sobreescribe `suspendido`).
 */
export async function consultarEstadoVerificacionActual(
  usuario: PerfilUsuarioAtril
): Promise<PerfilUsuarioAtril> {
  const { data, error } = await supabase
    .from('usuarios')
    .select('*')
    .eq('id', usuario.id)
    .maybeSingle();

  if (error) {
    throw new Error(
      'No se pudo comprobar tu estado en Supabase en este momento. Verifica tu conexión e intenta de nuevo.'
    );
  }

  if (!data) {
    return usuario;
  }

  return construirPerfilDesdeFuenteBD({
    ...(data as Partial<Usuario>),
    id: usuario.id,
    email: usuario.email,
  });
}

export async function signUpStudent(
  input: SignUpStudentInput
): Promise<PerfilUsuarioAtril> {
  return registrarUsuarioUnificado({
    email: input.email,
    password: input.password,
    nombreCompleto: input.nombreCompleto,
    cedula: input.cedula || '',
    telefono: input.telefono || '',
    rol: 'estudiante',
    tipoEstudiante: input.tipoEstudiante,
    esMenor: input.esMenor ?? input.tipoEstudiante === 'apoderado',
    nombreRepresentante: input.nombreRepresentante,
    cedulaRepresentante: input.cedulaRepresentante,
  });
}

export async function signInStudent(
  email: string,
  password: string
): Promise<PerfilUsuarioAtril> {
  return iniciarSesionUnificado(email, password);
}

/**
 * Recupera la sesión activa desde Supabase Auth y lee el estado real desde `public.usuarios`.
 */
export async function getCurrentSessionUser(): Promise<PerfilUsuarioAtril | null> {
  try {
    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError || !sessionData.session?.user) {
      return null;
    }

    const user = sessionData.session.user;
    const meta = (user.user_metadata || {}) as Record<string, unknown>;

    const { data: usuarioData } = await supabase
      .from('usuarios')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (usuarioData) {
      return construirPerfilDesdeFuenteBD(
        {
          ...(usuarioData as Partial<Usuario>),
          id: user.id,
          email: user.email || '',
        },
        meta
      );
    }

    return construirPerfilDesdeFuenteBD(
      {
        id: user.id,
        email: user.email || '',
        estado_verificacion: 'pendiente',
      },
      meta
    );
  } catch {
    return null;
  }
}

/**
 * Cierra sesión en Supabase Auth y purga todas las cachés locales en memoria (ROB-01).
 */
export async function signOut(): Promise<void> {
  limpiarCacheAdmin();
  limpiarCacheChat();
  resetCacheResenasLocal();
  limpiarCacheSeguidos();

  const { error } = await supabase.auth.signOut();
  if (error) {
    throw new Error('No se pudo cerrar sesión correctamente. Intenta nuevamente.');
  }
}

/**
 * Cierra TODAS las sesiones activas de la cuenta en todos los dispositivos (`scope: 'global'`)
 * y purga todas las cachés locales en memoria (mitigación de secuestro de sesión — Punto #14).
 */
export async function cerrarSesionGlobal(): Promise<void> {
  const correlationId = createCorrelationId('gsignout');
  const startedAt = Date.now();

  limpiarCacheAdmin();
  limpiarCacheChat();
  resetCacheResenasLocal();
  limpiarCacheSeguidos();

  const { error } = await supabase.auth.signOut({ scope: 'global' });
  if (error) {
    logger.error({
      flow: 'auth_global_signout',
      action: 'cerrar_sesion_global',
      correlationId,
      status: 'error',
      durationMs: Date.now() - startedAt,
      error,
      errorCode: 'AUTH_GLOBAL_SIGNOUT_FAILED',
    });
    throw new Error('No se pudo cerrar sesión en todos los dispositivos. Intenta nuevamente.');
  }

  logger.info({
    flow: 'auth_global_signout',
    action: 'cerrar_sesion_global',
    correlationId,
    status: 'ok',
    durationMs: Date.now() - startedAt,
  });
}

/**
 * Permite al usuario autenticado cambiar su propia contraseña desde Mi Perfil.
 * Exige mínimo 8 caracteres y confirmación coincidente; jamás registra la contraseña en logs.
 */
export async function cambiarContrasenaActual(
  nuevaContrasena: string,
  confirmarContrasena: string
): Promise<void> {
  const correlationId = createCorrelationId('pwd');
  const startedAt = Date.now();

  const checkPwd = validarFortalezaContrasena(nuevaContrasena);
  if (!checkPwd.esValida) {
    throw new Error(
      checkPwd.error ||
        `La nueva contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres con letras y números.`
    );
  }
  if (nuevaContrasena !== confirmarContrasena) {
    throw new Error('Las contraseñas no coinciden. Verifica ambos campos.');
  }

  const { error } = await supabase.auth.updateUser({
    password: nuevaContrasena,
  });

  if (error) {
    const msgLower = (error.message || '').toLowerCase();
    const mensajeSeguro =
      msgLower.includes('same password') || msgLower.includes('different from the old')
        ? 'La nueva contraseña debe ser diferente a tu contraseña actual.'
        : msgLower.includes('fetch') || msgLower.includes('network')
        ? 'No se pudo conectar con Supabase. Verifica tu conexión e intenta de nuevo.'
        : 'No se pudo actualizar tu contraseña. Verifica tu sesión e intenta nuevamente.';
    logger.error({
      flow: 'auth_password_change',
      action: 'cambiar_contrasena_actual',
      correlationId,
      status: 'error',
      durationMs: Date.now() - startedAt,
      error,
      errorCode: 'AUTH_PASSWORD_UPDATE_FAILED',
    });
    throw new Error(mensajeSeguro);
  }

  logger.info({
    flow: 'auth_password_change',
    action: 'cambiar_contrasena_actual',
    correlationId,
    status: 'ok',
    durationMs: Date.now() - startedAt,
  });
}

export async function registrarUsuarioConRol(
  input: RegistroUsuarioInput
): Promise<Usuario> {
  const rolV5 = normalizarRolV5(input.rol);
  return registrarUsuarioUnificado({
    email: input.email,
    password: input.password,
    nombreCompleto: input.nombre_completo,
    cedula: input.cedula_identidad,
    telefono: input.telefono,
    rol: rolV5 === 'docente' ? 'docente' : 'estudiante',
  });
}

export async function iniciarSesionConRol(
  email: string,
  password: string
): Promise<Usuario> {
  return iniciarSesionUnificado(email, password);
}
