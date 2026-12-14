// src/lib/validation.ts
/**
 * Validación centralizada de reglas de negocio y sanitización (SEG-05, SEG-06, ROB-05).
 * Compartida entre la interfaz (AuthLandingScreen), los servicios (authService, chatService,
 * reviewService) y las pruebas automatizadas para evitar divergencias cliente/servicio.
 */

export const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const REGEX_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Identificador seguro para filtros PostgREST (UUID o ID sintético de test, sin operadores DSL) */
export const REGEX_SAFE_ID = /^[a-zA-Z0-9_-]{3,64}$/;
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_CHAT_MESSAGE_LENGTH = 2000;
export const MAX_BIO_LENGTH = 800;
export const MAX_TRAYECTORIA_LENGTH = 1200;
export const MAX_MUESTRAS_MULTIMEDIA = 6;

export type TipoDocumentoIdentidad = 'cedula_v' | 'cedula_e' | 'pasaporte';

/**
 * Normaliza un documento de identidad (cédula V-/E- o pasaporte P-) eliminando espacios
 * y guiones redundantes sin duplicar el prefijo cuando el usuario ya lo ingresó.
 */
export function formatearDocumentoIdentidad(
  tipo: TipoDocumentoIdentidad,
  numeroRaw: string
): string {
  const limpio = (numeroRaw || '').trim().toUpperCase();
  if (!limpio) return '';

  const sinPrefijo = limpio.replace(/^(?:[VEP](?:\s*-+\s*|\s+))+/i, '');

  if (tipo === 'cedula_v' || tipo === 'cedula_e') {
    const soloDigitos = sinPrefijo.replace(/\D+/g, '');
    if (!soloDigitos) return '';
    return `${tipo === 'cedula_v' ? 'V' : 'E'}-${soloDigitos}`;
  }

  const alfanumericoMayusculas = sinPrefijo.replace(/[^A-Z0-9]/g, '');
  if (!alfanumericoMayusculas) return '';
  return `P-${alfanumericoMayusculas}`;
}

/**
 * Valida formato y longitud de un documento de identidad (V-/E-: 5..12 dígitos;
 * Pasaporte P-: 5..15 caracteres alfanuméricos).
 */
export function validarDocumentoIdentidad(
  tipo: TipoDocumentoIdentidad,
  numeroRaw: string
): { esValido: boolean; documentoNormalizado: string; error?: string } {
  const documentoNormalizado = formatearDocumentoIdentidad(tipo, numeroRaw);

  if (tipo === 'cedula_v' || tipo === 'cedula_e') {
    const cuerpo = documentoNormalizado.replace(/^[VE]-/, '');
    if (!/^\d{5,12}$/.test(cuerpo)) {
      return {
        esValido: false,
        documentoNormalizado,
        error:
          tipo === 'cedula_v'
            ? 'Ingresa una cédula (V-) válida de 5 a 12 dígitos.'
            : 'Ingresa una cédula de extranjero (E-) válida de 5 a 12 dígitos.',
      };
    }
    return { esValido: true, documentoNormalizado };
  }

  const cuerpoPasaporte = documentoNormalizado.replace(/^P-/, '');
  if (!/^[A-Z0-9]{5,15}$/.test(cuerpoPasaporte)) {
    return {
      esValido: false,
      documentoNormalizado,
      error: 'Ingresa un pasaporte válido de 5 a 15 caracteres alfanuméricos.',
    };
  }
  return { esValido: true, documentoNormalizado };
}

export type PlataformaMultimediaPermitida =
  | 'youtube'
  | 'vimeo'
  | 'soundcloud'
  | 'spotify'
  | 'google_drive';

const DOMINIOS_POR_PLATAFORMA: Record<PlataformaMultimediaPermitida, readonly string[]> = {
  youtube: ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'music.youtube.com'],
  vimeo: ['vimeo.com', 'www.vimeo.com', 'player.vimeo.com'],
  soundcloud: ['soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com'],
  spotify: ['open.spotify.com'],
  google_drive: ['drive.google.com'],
};

/**
 * Extrae el identificador de un video de YouTube si la URL corresponde a YouTube.
 */
export function extraerYoutubeVideoId(urlRaw: string): string | null {
  try {
    const parsed = new URL(urlRaw.trim());
    const host = parsed.hostname.toLowerCase();
    if (host === 'youtu.be') {
      const id = parsed.pathname.replace(/^\/+/, '').split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host.endsWith('youtube.com')) {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const match = parsed.pathname.match(/^\/(?:embed|shorts|live)\/([a-zA-Z0-9_-]{11})/);
      if (match) return match[1];
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Valida que una URL de muestra artística sea estrictamente HTTPS y pertenezca a una
 * plataforma audiovisual/musical permitida (YouTube, Vimeo, SoundCloud, Spotify o Google Drive).
 * Bloquea protocolos inseguros (`javascript:`, `data:`, `http:`) y enlaces de contacto o pago externos.
 */
export function validarUrlMuestraMultimedia(urlRaw: string): {
  valida: boolean;
  plataforma?: PlataformaMultimediaPermitida;
  urlNormalizada?: string;
  youtubeId?: string | null;
  error?: string;
} {
  const limpia = (urlRaw || '').trim();
  if (!limpia) {
    return { valida: false, error: 'Ingresa el enlace HTTPS de tu muestra de audio o video.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(limpia);
  } catch {
    return {
      valida: false,
      error: 'El enlace no tiene un formato válido (debe iniciar con https://).',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valida: false,
      error: 'Por seguridad, solo se permiten enlaces HTTPS verificados.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  for (const [plataforma, dominios] of Object.entries(DOMINIOS_POR_PLATAFORMA) as [
    PlataformaMultimediaPermitida,
    readonly string[],
  ][]) {
    if (dominios.includes(host)) {
      return {
        valida: true,
        plataforma,
        urlNormalizada: parsed.toString(),
        youtubeId: plataforma === 'youtube' ? extraerYoutubeVideoId(parsed.toString()) : null,
      };
    }
  }

  return {
    valida: false,
    error:
      'Solo se permiten enlaces de YouTube, Vimeo, SoundCloud, Spotify o Google Drive (sin enlaces de contacto o pago externo).',
  };
}

export interface MuestraMultimediaValidacionInput {
  id?: string;
  titulo: string;
  tipo: 'video' | 'audio';
  url: string;
  descripcion?: string;
}

export function validarMuestraMultimedia(input: MuestraMultimediaValidacionInput): {
  esValida: boolean;
  error?: string;
  muestraNormalizada?: {
    id: string;
    titulo: string;
    tipo: 'video' | 'audio';
    url: string;
    plataforma: PlataformaMultimediaPermitida;
    descripcion?: string;
  };
} {
  const titulo = (input.titulo || '').trim();
  if (titulo.length < 3 || titulo.length > 90) {
    return {
      esValida: false,
      error: 'El título de la muestra debe tener entre 3 y 90 caracteres.',
    };
  }

  const tipo: 'video' | 'audio' = input.tipo === 'audio' ? 'audio' : 'video';
  const checkUrl = validarUrlMuestraMultimedia(input.url);
  if (!checkUrl.valida || !checkUrl.plataforma || !checkUrl.urlNormalizada) {
    return { esValida: false, error: checkUrl.error };
  }

  const descripcion = (input.descripcion || '').trim().slice(0, 180);
  return {
    esValida: true,
    muestraNormalizada: {
      id: (input.id || `muestra-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`).trim(),
      titulo,
      tipo,
      url: checkUrl.urlNormalizada,
      plataforma: checkUrl.plataforma,
      ...(descripcion ? { descripcion } : {}),
    },
  };
}

export function validarMuroPublicoArtista(input: {
  bio: string;
  trayectoria: string;
  areasCertificadas: string[];
  muestrasMultimedia: MuestraMultimediaValidacionInput[];
}): {
  esValido: boolean;
  errores: Record<string, string>;
} {
  const errores: Record<string, string> = {};
  const bio = (input.bio || '').trim();
  const trayectoria = (input.trayectoria || '').trim();

  if (bio.length < 20) {
    errores.bio = 'Describe tu biografía y enfoque pedagógico en al menos 20 caracteres.';
  } else if (bio.length > MAX_BIO_LENGTH) {
    errores.bio = `La biografía no puede superar ${MAX_BIO_LENGTH} caracteres.`;
  }

  if (trayectoria.length > MAX_TRAYECTORIA_LENGTH) {
    errores.trayectoria = `La trayectoria no puede superar ${MAX_TRAYECTORIA_LENGTH} caracteres.`;
  }

  if (!Array.isArray(input.areasCertificadas) || input.areasCertificadas.length === 0) {
    errores.areasCertificadas = 'Selecciona al menos una cátedra oficial.';
  }

  if (!Array.isArray(input.muestrasMultimedia)) {
    errores.muestrasMultimedia = 'La lista de muestras multimedia es inválida.';
  } else if (input.muestrasMultimedia.length > MAX_MUESTRAS_MULTIMEDIA) {
    errores.muestrasMultimedia = `Puedes publicar hasta ${MAX_MUESTRAS_MULTIMEDIA} muestras de audio o video.`;
  } else {
    const urlsVistas = new Set<string>();
    for (const m of input.muestrasMultimedia) {
      const v = validarMuestraMultimedia(m);
      if (!v.esValida || !v.muestraNormalizada) {
        errores.muestrasMultimedia = v.error || 'Una de las muestras multimedia es inválida.';
        break;
      }
      const key = v.muestraNormalizada.url.toLowerCase();
      if (urlsVistas.has(key)) {
        errores.muestrasMultimedia = 'Hay enlaces multimedia duplicados en tu muro.';
        break;
      }
      urlsVistas.add(key);
    }
  }

  return {
    esValido: Object.keys(errores).length === 0,
    errores,
  };
}

export interface FormValidationInput {
  modoAuth: 'login' | 'registro';
  rolRegistro: 'estudiante' | 'docente';
  esMenorEdad: boolean;
  nombreCompleto: string;
  cedula: string;
  telefono: string;
  email: string;
  password: string;
  confirmPassword?: string;
  modoLogin?: 'email' | TipoDocumentoIdentidad;
  documentoLogin?: string;
  areaDocente?: string;
  nombreRepresentante?: string;
  cedulaRepresentante?: string;
  aceptoTerminos?: boolean;
}

const CONTRASENAS_COMUNES_BLOQUEADAS = new Set([
  '12345678',
  '123456789',
  '1234567890',
  '00000000',
  '11111111',
  'password',
  'password1',
  'password123',
  'qwerty123',
  'abc12345',
  'admin123',
  'atril123',
  'atril2026',
  'fundaoboe1',
  'fundaoboe123',
  'contrasena1',
  'clave123',
]);

/**
 * Valida fortaleza mínima de contraseñas nuevas (registro y cambio de contraseña — Punto #13):
 * - Al menos 8 caracteres
 * - Al menos una letra y un número
 * - No puede pertenecer a la lista de contraseñas comunes o predecibles
 */
export function validarFortalezaContrasena(password?: string | null): {
  esValida: boolean;
  error?: string;
} {
  const pwd = typeof password === 'string' ? password : '';
  if (pwd.length < MIN_PASSWORD_LENGTH) {
    return {
      esValida: false,
      error: `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`,
    };
  }
  if (!/[A-Za-zÁÉÍÓÚáéíóúÑñ]/.test(pwd) || !/\d/.test(pwd)) {
    return {
      esValida: false,
      error: 'La contraseña debe combinar al menos una letra y un número.',
    };
  }
  if (CONTRASENAS_COMUNES_BLOQUEADAS.has(pwd.trim().toLowerCase())) {
    return {
      esValida: false,
      error: 'Esa contraseña es muy común y fácil de adivinar. Elige una más segura.',
    };
  }
  return { esValida: true };
}

export function esUuidValido(valor?: string | null): boolean {
  return typeof valor === 'string' && REGEX_UUID.test(valor.trim());
}

export function esIdentificadorSeguro(valor?: string | null): boolean {
  return typeof valor === 'string' && REGEX_SAFE_ID.test(valor.trim());
}

/**
 * Valida los campos de inicio de sesión o registro unificado v5.0 (incluyendo LOPNNA).
 */
export function validarFormularioAuthV5(input: FormValidationInput): {
  esValido: boolean;
  errores: Record<string, string>;
} {
  const errores: Record<string, string> = {};

  if (input.modoAuth === 'registro') {
    if (!input.nombreCompleto.trim() || input.nombreCompleto.trim().length < 3) {
      errores.nombreCompleto = 'Ingresa nombre y apellido completos (mínimo 3 caracteres).';
    }
    if (!input.cedula.trim() || input.cedula.trim().length < 5) {
      errores.cedula = 'Ingresa un número de cédula o documento válido (mínimo 5 caracteres).';
    }
    if (!input.telefono.trim() || input.telefono.trim().length < 7) {
      errores.telefono = 'Ingresa un teléfono de contacto válido (mínimo 7 dígitos).';
    }

    if (input.rolRegistro === 'docente') {
      if (!input.areaDocente || !input.areaDocente.trim()) {
        errores.areaDocente = 'Selecciona o indica tu cátedra principal.';
      }
    } else if (input.esMenorEdad) {
      if (!input.nombreRepresentante || input.nombreRepresentante.trim().length < 3) {
        errores.nombreRepresentante =
          'Ingresa el nombre y apellido del padre o representante legal (obligatorio LOPNNA).';
      }
      if (!input.cedulaRepresentante || input.cedulaRepresentante.trim().length < 5) {
        errores.cedulaRepresentante =
          'Ingresa la cédula de identidad del representante legal (obligatorio LOPNNA).';
      }
    }

    if (input.aceptoTerminos === false) {
      errores.terminos =
        'Debes aceptar los Términos de Uso y la Política de Privacidad de Fundaoboe.';
    }
  }

  const usaDocumentoLogin =
    input.modoAuth === 'login' &&
    Boolean(input.modoLogin && input.modoLogin !== 'email');

  if (usaDocumentoLogin && input.modoLogin && input.modoLogin !== 'email') {
    const checkDoc = validarDocumentoIdentidad(
      input.modoLogin,
      input.documentoLogin || ''
    );
    if (!checkDoc.esValido && checkDoc.error) {
      errores.documentoLogin = checkDoc.error;
    }
  } else if (!input.email.trim() || !REGEX_EMAIL.test(input.email.trim())) {
    errores.email = 'Ingresa un correo electrónico válido (ej. usuario@correo.com).';
  }

  if (input.modoAuth === 'registro') {
    const checkPwd = validarFortalezaContrasena(input.password);
    if (!checkPwd.esValida && checkPwd.error) {
      errores.password = checkPwd.error;
    }
    if (
      input.confirmPassword !== undefined &&
      input.confirmPassword !== input.password
    ) {
      errores.confirmPassword = 'Las contraseñas no coinciden.';
    }
  } else if (!input.password || !input.password.trim()) {
    errores.password = 'Ingresa tu contraseña.';
  }

  return {
    esValido: Object.keys(errores).length === 0,
    errores,
  };
}

/**
 * Protege la identidad de estudiantes menores de edad en reseñas públicas (SEG-05 / LOPNNA).
 * Si `esMenor` es true, jamás expone el nombre completo del menor; devuelve iniciales + etiqueta.
 */
export function formatearNombrePublicoResena(
  nombreRaw: string,
  esMenor?: boolean
): string {
  const limpio = (nombreRaw || '').trim();
  if (!esMenor) {
    return limpio || 'Estudiante Verificado';
  }
  const primeraLetra = limpio ? limpio[0].toUpperCase() : 'E';
  return `${primeraLetra}. (Estudiante Verificado • Representante)`;
}
