// src/services/teacherCatalogService.ts
/**
 * Directorio Público de Docentes y Muro Público del Artista — ATRIL v5.0 (Fundaoboe — 100 % Online).
 * - Lee `nombre_publico`, `bio`, `trayectoria`, `muestras_multimedia`, `area_principal`,
 *   `areas_certificadas` y `nivel_docente` sin exponer PII (SEG-03, ROB-04).
 * - Soporta paginación `.range()` (ROB-03), compatibilidad pre-migración 20261205/20261206
 *   y validación estricta de enlaces multimedia HTTPS de plataformas permitidas.
 */
import { supabase } from '../lib/supabase';
import {
  ActualizarMuroArtistaInput,
  DocenteCatalogoItem,
  FiltrosCatalogoDocentes,
  ModalidadClase,
  MuestraMultimediaArtista,
} from '../types/atril.types';
import { createCorrelationId, logger } from '../lib/logger';
import {
  esIdentificadorSeguro,
  MAX_MUESTRAS_MULTIMEDIA,
  validarMuestraMultimedia,
  validarMuroPublicoArtista,
} from '../lib/validation';

export const AREAS_CATEDRAS_OFICIALES: readonly string[] = [
  'Oboe Sinfónico',
  'Guitarra Clásica',
  'Cuatro Venezolano',
  'Fagot',
  'Violín',
  'Canto',
  'Armonía',
  'Lenguaje Musical',
] as const;

export function normalizarModalidadClase(_raw?: string | null): ModalidadClase {
  return 'online_en_vivo';
}

interface PerfilProfesorJoinRow {
  id: string;
  user_id: string;
  nombre_publico?: string | null;
  bio: string | null;
  trayectoria?: string | null;
  area_principal?: string | null;
  areas_certificadas?: string[] | null;
  instrumentos: string[] | null;
  modalidades: string[] | null;
  verificado_fundaoboe: boolean | null;
  muro_publico?: boolean | null;
  nivel_docente?: string | null;
  muestras_multimedia?: unknown;
  usuarios?:
    | { id: string; nombre_completo: string }
    | { id: string; nombre_completo: string }[]
    | null;
}

/**
 * Normaliza y sanitiza muestras multimedia provenientes de BD (defensa en profundidad:
 * descarta enlaces que no cumplan la lista blanca HTTPS o superen el límite máximo).
 */
export function sanitizarMuestrasMultimedia(raw: unknown): MuestraMultimediaArtista[] {
  if (!Array.isArray(raw)) return [];
  const limpias: MuestraMultimediaArtista[] = [];
  const vistas = new Set<string>();

  for (const item of raw) {
    if (limpias.length >= MAX_MUESTRAS_MULTIMEDIA) break;
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const valid = validarMuestraMultimedia({
      id: typeof rec.id === 'string' ? rec.id : undefined,
      titulo: typeof rec.titulo === 'string' ? rec.titulo : '',
      tipo: rec.tipo === 'audio' ? 'audio' : 'video',
      url: typeof rec.url === 'string' ? rec.url : '',
      descripcion: typeof rec.descripcion === 'string' ? rec.descripcion : undefined,
    });
    if (valid.esValida && valid.muestraNormalizada) {
      const key = valid.muestraNormalizada.url.toLowerCase();
      if (!vistas.has(key)) {
        vistas.add(key);
        limpias.push(valid.muestraNormalizada);
      }
    }
  }
  return limpias;
}

/**
 * Fichas demostrativas 100 % online para vista previa cuando Supabase no está configurado
 * o aún no tiene docentes cargados (sin referencias presenciales ni tarifas).
 */
const DOCENTES_INSTITUCIONALES_FALLBACK: DocenteCatalogoItem[] = [
  {
    id: 'ficha-prof-01',
    profesor_id: '99999999-9999-9999-9999-999999999999',
    nombre: 'Mtro. José Gregorio Sanabria',
    bio: 'Solista principal y formador titular de la Academia Fundaoboe. Especialista en técnica de embocadura, calibración de cañas y repertorio orquestal en línea.',
    trayectoria:
      'Más de 18 años en formación orquestal sinfónica, talleres internacionales de construcción de cañas y dirección de la cátedra principal de Oboe en Fundaoboe.',
    areaPrincipal: 'Oboe Sinfónico',
    areasCertificadas: ['Oboe Sinfónico', 'Lenguaje Musical', 'Armonía'],
    instrumentos: ['Oboe Sinfónico', 'Lenguaje Musical', 'Armonía'],
    modalidades: ['online_en_vivo'],
    nivel_docente: 'Maestro Titular • Solista Fundaoboe',
    muestrasMultimedia: [
      {
        id: 'demo-oboe-1',
        titulo: 'Estudio de sonido y embocadura en Oboe Sinfónico',
        tipo: 'video',
        url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
        plataforma: 'youtube',
        descripcion: 'Demostración de postura, columna de aire y articulación.',
      },
    ],
    verificado_fundaoboe: true,
    muroPublico: true,
    esDemo: true,
  },
  {
    id: 'ficha-prof-02',
    profesor_id: '88888888-8888-8888-8888-888888888888',
    nombre: 'Prof. Valentina Meneses',
    bio: 'Cátedra superior de Fagot y Música de Cámara. 12 años de experiencia en formación sinfónica juvenil, postura e interpretación académica en línea.',
    trayectoria:
      'Egresada con honores en interpretación de Fagot. Integrante de ensambles sinfónicos y formadora de jóvenes músicos en modalidad virtual.',
    areaPrincipal: 'Fagot',
    areasCertificadas: ['Fagot', 'Lenguaje Musical'],
    instrumentos: ['Fagot', 'Lenguaje Musical'],
    modalidades: ['online_en_vivo'],
    nivel_docente: 'Cátedra Superior • Aval Fundaoboe',
    muestrasMultimedia: [],
    verificado_fundaoboe: true,
    muroPublico: true,
    esDemo: true,
  },
  {
    id: 'ficha-prof-03',
    profesor_id: '77777777-7777-7777-7777-777777777777',
    nombre: 'Mtro. Leonardo Montilla',
    bio: 'Concertista y pedagogo de Guitarra Clásica y Cuatro Venezolano. Especialista en polifonía, repertorio tradicional venezolano y lectura aplicada online.',
    trayectoria:
      'Concertista invitado en festivales latinoamericanos de guitarra clásica y arreglista para cuerdas pulsadas venezolanas.',
    areaPrincipal: 'Guitarra Clásica',
    areasCertificadas: ['Guitarra Clásica', 'Cuatro Venezolano', 'Armonía'],
    instrumentos: ['Guitarra Clásica', 'Cuatro Venezolano', 'Armonía'],
    modalidades: ['online_en_vivo'],
    nivel_docente: 'Concertista Titular • Cátedra de Cuerdas Pulsadas',
    muestrasMultimedia: [],
    verificado_fundaoboe: true,
    muroPublico: true,
    esDemo: true,
  },
  {
    id: 'ficha-prof-04',
    profesor_id: '66666666-6666-6666-6666-666666666666',
    nombre: 'Prof. Mariana Salcedo',
    bio: 'Violinista sinfónica y preparadora de fila. Enfoque en afinación, golpes de arco, técnica de mano izquierda y preparación de audiciones online.',
    trayectoria:
      'Primera fila de violines y docente de preparación de audiciones sinfónicas para estudiantes de nivel intermedio y avanzado.',
    areaPrincipal: 'Violín',
    areasCertificadas: ['Violín', 'Lenguaje Musical'],
    instrumentos: ['Violín', 'Lenguaje Musical'],
    modalidades: ['online_en_vivo'],
    nivel_docente: 'Formadora Orquestal • Cátedra de Violín',
    muestrasMultimedia: [],
    verificado_fundaoboe: true,
    muroPublico: true,
    esDemo: true,
  },
  {
    id: 'ficha-prof-05',
    profesor_id: '55555555-5555-5555-5555-555555555555',
    nombre: 'Prof. Adriana Villamizar',
    bio: 'Cátedra de Canto Lírico, técnica vocal, respiración diafragmática y entrenamiento auditivo para jóvenes y adultos en formación académica online.',
    trayectoria:
      'Soprano lírica y pedagoga vocal certificada con trayectoria en dirección coral juvenil y técnica saludable de proyección.',
    areaPrincipal: 'Canto',
    areasCertificadas: ['Canto', 'Lenguaje Musical', 'Armonía'],
    instrumentos: ['Canto', 'Lenguaje Musical', 'Armonía'],
    modalidades: ['online_en_vivo'],
    nivel_docente: 'Pedagoga Vocal Certificada • Aval Fundaoboe',
    muestrasMultimedia: [],
    verificado_fundaoboe: true,
    muroPublico: true,
    esDemo: true,
  },
];

function extraerNombrePublico(row: PerfilProfesorJoinRow): string {
  if (row.nombre_publico && row.nombre_publico.trim()) {
    return row.nombre_publico.trim();
  }
  if (!row.usuarios) {
    return 'Maestro Verificado Fundaoboe';
  }
  if (Array.isArray(row.usuarios)) {
    return row.usuarios[0]?.nombre_completo || 'Maestro Verificado Fundaoboe';
  }
  return row.usuarios.nombre_completo || 'Maestro Verificado Fundaoboe';
}

export function homologarAreaMusical(etiquetaRaw: string): string {
  const limpio = etiquetaRaw.trim();
  const lower = limpio.toLowerCase();
  if (lower === 'oboe' || lower.includes('oboe')) return 'Oboe Sinfónico';
  if (lower.includes('guitarra')) return 'Guitarra Clásica';
  if (lower.includes('cuatro')) return 'Cuatro Venezolano';
  if (lower.includes('fagot')) return 'Fagot';
  if (lower.includes('violin') || lower.includes('violín')) return 'Violín';
  if (lower.includes('canto') || lower.includes('vocal')) return 'Canto';
  if (lower.includes('armonia') || lower.includes('armonía')) return 'Armonía';
  if (lower.includes('lenguaje') || lower.includes('solfeo') || lower.includes('teoría')) {
    return 'Lenguaje Musical';
  }
  return limpio || 'Oboe Sinfónico';
}

function mapearFilaADocenteCatalogo(row: PerfilProfesorJoinRow): DocenteCatalogoItem {
  const listaOrigen =
    Array.isArray(row.areas_certificadas) && row.areas_certificadas.length > 0
      ? row.areas_certificadas
      : Array.isArray(row.instrumentos) && row.instrumentos.length > 0
      ? row.instrumentos
      : ['Oboe Sinfónico', 'Lenguaje Musical'];

  const areasCertificadas = Array.from(
    new Set(listaOrigen.map((item) => homologarAreaMusical(item)))
  );

  const areaPrincipal = row.area_principal
    ? homologarAreaMusical(row.area_principal)
    : areasCertificadas[0] ?? 'Oboe Sinfónico';

  return {
    id: row.id,
    profesor_id: row.user_id || row.id,
    nombre: extraerNombrePublico(row),
    bio:
      row.bio?.trim() ||
      'Docente verificado por el consejo académico de Fundaoboe para formación musical en línea.',
    trayectoria: row.trayectoria?.trim() || '',
    areaPrincipal,
    areasCertificadas,
    instrumentos: areasCertificadas,
    modalidades: ['online_en_vivo'],
    nivel_docente:
      row.nivel_docente?.trim() || 'Docente Certificado • Aval Fundaoboe',
    muestrasMultimedia: sanitizarMuestrasMultimedia(row.muestras_multimedia),
    verificado_fundaoboe: Boolean(row.verificado_fundaoboe ?? true),
    muroPublico: row.muro_publico !== false,
    esDemo: false,
  };
}

function normalizarTextoBusqueda(texto: string): string {
  return (texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function aplicarFiltrosLocales(
  lista: DocenteCatalogoItem[],
  filtros?: FiltrosCatalogoDocentes
): DocenteCatalogoItem[] {
  if (!filtros) return lista;

  return lista.filter((docente) => {
    if (filtros.soloMuroPublico && docente.muroPublico === false) {
      return false;
    }

    const terminoArea = normalizarTextoBusqueda(
      filtros.area ?? filtros.instrumento ?? ''
    );
    if (terminoArea.length > 0) {
      const coincideAreaPrincipal = normalizarTextoBusqueda(
        docente.areaPrincipal
      ).includes(terminoArea);
      const coincideAreas = docente.areasCertificadas.some((a) =>
        normalizarTextoBusqueda(a).includes(terminoArea)
      );
      const coincideNombre = normalizarTextoBusqueda(docente.nombre).includes(
        terminoArea
      );
      const coincideBio = normalizarTextoBusqueda(docente.bio).includes(
        terminoArea
      );
      const coincideTrayectoria = normalizarTextoBusqueda(
        docente.trayectoria
      ).includes(terminoArea);
      if (
        !coincideAreaPrincipal &&
        !coincideAreas &&
        !coincideNombre &&
        !coincideBio &&
        !coincideTrayectoria
      ) {
        return false;
      }
    }
    return true;
  });
}

const SELECT_MURO_COMPLETO = `
  id,
  user_id,
  nombre_publico,
  bio,
  trayectoria,
  area_principal,
  areas_certificadas,
  instrumentos,
  modalidades,
  nivel_docente,
  muestras_multimedia,
  verificado_fundaoboe,
  muro_publico,
  usuarios (
    id,
    nombre_completo
  )
`;

const SELECT_PRE_20261208 = `
  id,
  user_id,
  nombre_publico,
  bio,
  trayectoria,
  area_principal,
  areas_certificadas,
  instrumentos,
  modalidades,
  nivel_docente,
  muestras_multimedia,
  verificado_fundaoboe,
  usuarios (
    id,
    nombre_completo
  )
`;

const SELECT_PRE_20261206 = `
  id,
  user_id,
  nombre_publico,
  bio,
  area_principal,
  areas_certificadas,
  instrumentos,
  modalidades,
  nivel_docente,
  verificado_fundaoboe,
  usuarios (
    id,
    nombre_completo
  )
`;

const SELECT_PRE_20261205 = `
  id,
  user_id,
  bio,
  area_principal,
  areas_certificadas,
  instrumentos,
  modalidades,
  nivel_docente,
  verificado_fundaoboe,
  usuarios (
    id,
    nombre_completo
  )
`;

function esErrorColumnaFaltante(error: { message?: string } | null | undefined): boolean {
  const msg = (error?.message || '').toLowerCase();
  return (
    msg.includes('column') ||
    msg.includes('muro_publico') ||
    msg.includes('trayectoria') ||
    msg.includes('muestras_multimedia') ||
    msg.includes('nombre_publico')
  );
}

async function consultarPerfilesProfesoresConRespaldo(options: {
  userId?: string;
  offset?: number;
  limit?: number;
}): Promise<{ data: unknown; error: { message?: string } | null }> {
  const selectors = [
    SELECT_MURO_COMPLETO,
    SELECT_PRE_20261208,
    SELECT_PRE_20261206,
    SELECT_PRE_20261205,
  ];

  let lastData: unknown = null;
  let lastError: { message?: string } | null = null;

  for (const sel of selectors) {
    if (options.userId) {
      const res = await supabase
        .from('perfiles_profesores')
        .select(sel)
        .eq('user_id', options.userId)
        .maybeSingle();
      lastData = res.data;
      lastError = res.error;
    } else {
      const offset = options.offset ?? 0;
      const limit = options.limit ?? 50;
      const res = await supabase
        .from('perfiles_profesores')
        .select(sel)
        .eq('verificado_fundaoboe', true)
        .range(offset, offset + limit - 1);
      lastData = res.data;
      lastError = res.error;
    }

    if (!lastError || !esErrorColumnaFaltante(lastError)) {
      break;
    }
  }

  return { data: lastData, error: lastError };
}

/**
 * Consulta el directorio de docentes verificados por Fundaoboe
 * junto con su Muro Público del Artista (biografía, trayectoria y muestras multimedia).
 */
export async function obtenerCatalogoDocentes(
  filtros?: FiltrosCatalogoDocentes
): Promise<DocenteCatalogoItem[]> {
  const correlationId = createCorrelationId('dir');
  const startedAt = Date.now();
  const limit = Math.min(100, Math.max(1, filtros?.limit ?? 50));
  const offset = Math.max(0, filtros?.offset ?? 0);

  try {
    const { data, error } = await consultarPerfilesProfesoresConRespaldo({
      offset,
      limit,
    });

    if (!error && Array.isArray(data) && data.length > 0) {
      const mapeados = (data as unknown as PerfilProfesorJoinRow[]).map(
        mapearFilaADocenteCatalogo
      );
      const filtrados = aplicarFiltrosLocales(mapeados, filtros);
      logger.info({
        flow: 'teacher_directory',
        action: 'obtener_catalogo_docentes',
        correlationId,
        status: 'ok',
        durationMs: Date.now() - startedAt,
        metadata: {
          source: 'supabase',
          totalResult: filtrados.length,
          hasAreaFilter: Boolean(filtros?.area || filtros?.instrumento),
        },
      });
      return filtrados;
    }
  } catch {
    // Fallback solo para modo offline / sin proyecto remoto configurado
  }

  const filtradosFallback = aplicarFiltrosLocales(
    DOCENTES_INSTITUCIONALES_FALLBACK,
    filtros
  ).slice(offset, offset + limit);

  logger.info({
    flow: 'teacher_directory',
    action: 'obtener_catalogo_docentes',
    correlationId,
    status: 'ok',
    durationMs: Date.now() - startedAt,
    metadata: {
      source: 'institutional_fallback',
      totalResult: filtradosFallback.length,
    },
  });
  return filtradosFallback;
}

/**
 * Obtiene el perfil académico y Muro Público de un docente por su identificador (`profesor_id` o `id`).
 * ROB-04: Si el ID no existe, lanza un error explícito en lugar de retornar otro profesor.
 */
export async function obtenerDocentePorId(
  profesorId: string
): Promise<DocenteCatalogoItem> {
  if (!profesorId || !profesorId.trim()) {
    throw new Error('El identificador del profesor (profesorId) es obligatorio.');
  }

  const idLimpio = profesorId.trim();
  const catalogo = await obtenerCatalogoDocentes({ limit: 100 });
  const encontrado = catalogo.find(
    (d) => d.profesor_id === idLimpio || d.id === idLimpio
  );

  if (!encontrado) {
    throw new Error(
      'No se encontró un perfil de docente verificado para el identificador solicitado.'
    );
  }

  return encontrado;
}

/**
 * Consulta la ficha editable propia del docente autenticado en `perfiles_profesores`.
 */
export async function obtenerPerfilDocentePropio(
  userId: string
): Promise<DocenteCatalogoItem | null> {
  if (!userId || !esIdentificadorSeguro(userId)) {
    return null;
  }

  const { data, error } = await consultarPerfilesProfesoresConRespaldo({
    userId: userId.trim(),
  });

  if (error || !data) {
    return null;
  }

  return mapearFilaADocenteCatalogo(data as unknown as PerfilProfesorJoinRow);
}

/**
 * Guarda o actualiza el Muro Público del Artista (biografía, trayectoria, cátedras y muestras
 * multimedia de audio/video) validando todas las reglas de negocio y seguridad.
 */
export async function guardarMuroPublicoArtista(
  input: ActualizarMuroArtistaInput
): Promise<{ perfil: DocenteCatalogoItem; avisoCompatibilidad?: string }> {
  const correlationId = createCorrelationId('wall');
  const startedAt = Date.now();

  if (!input.userId || !esIdentificadorSeguro(input.userId)) {
    throw new Error('Identificador de docente inválido para actualizar el muro.');
  }

  const areasHomologadas = Array.from(
    new Set(
      (input.areasCertificadas || [])
        .map((a) => homologarAreaMusical(a))
        .filter((a) => a.trim().length > 0)
    )
  );
  const areaPrincipal = input.areaPrincipal
    ? homologarAreaMusical(input.areaPrincipal)
    : areasHomologadas[0] ?? 'Oboe Sinfónico';
  if (!areasHomologadas.includes(areaPrincipal)) {
    areasHomologadas.unshift(areaPrincipal);
  }

  const validacion = validarMuroPublicoArtista({
    bio: input.bio,
    trayectoria: input.trayectoria,
    areasCertificadas: areasHomologadas,
    muestrasMultimedia: input.muestrasMultimedia,
  });

  if (!validacion.esValido) {
    const primerError = Object.values(validacion.errores)[0] || 'Datos del muro inválidos.';
    throw new Error(primerError);
  }

  const muestrasValidadas: MuestraMultimediaArtista[] = [];
  for (const m of input.muestrasMultimedia) {
    const res = validarMuestraMultimedia(m);
    if (!res.esValida || !res.muestraNormalizada) {
      throw new Error(res.error || 'Una muestra multimedia no cumple las reglas de seguridad.');
    }
    muestrasValidadas.push(res.muestraNormalizada);
  }

  const bioLimpia = input.bio.trim();
  const trayectoriaLimpia = (input.trayectoria || '').trim();
  const nombrePublicoLimpio = (input.nombrePublico || '').trim() || 'Maestro Verificado Fundaoboe';
  const nivelLimpio =
    (input.nivelDocente || '').trim() || 'Docente Certificado • Aval Fundaoboe';

  const muroPublicoValor = input.muroPublico ?? true;

  const payloadSinMuroPublico = {
    user_id: input.userId.trim(),
    nombre_publico: nombrePublicoLimpio,
    bio: bioLimpia,
    trayectoria: trayectoriaLimpia,
    area_principal: areaPrincipal,
    areas_certificadas: areasHomologadas,
    instrumentos: areasHomologadas,
    modalidades: ['online_en_vivo'],
    nivel_docente: nivelLimpio,
    muestras_multimedia: muestrasValidadas,
    verificado_fundaoboe: true,
  };

  const payloadCompleto = {
    ...payloadSinMuroPublico,
    muro_publico: muroPublicoValor,
  };

  let avisoCompatibilidad: string | undefined;

  let { data, error } = await supabase
    .from('perfiles_profesores')
    .upsert([payloadCompleto], { onConflict: 'user_id' })
    .select('*')
    .single();

  if (error && esErrorColumnaFaltante(error)) {
    // Respaldo controlado si la BD remota aún no aplicó la migración 20261208
    const retryPre20261208 = await supabase
      .from('perfiles_profesores')
      .upsert([payloadSinMuroPublico], { onConflict: 'user_id' })
      .select('*')
      .single();
    data = retryPre20261208.data;
    error = retryPre20261208.error;

    if (!error) {
      avisoCompatibilidad =
        'Se guardó tu muro artístico. Para persistir la visibilidad pública/privada en Supabase, aplica la migración 20261208_v5_virginia_auth_doc_and_wall.sql.';
    } else if (esErrorColumnaFaltante(error)) {
      // Respaldo controlado si la BD remota aún no aplicó la migración 20261206 (o 20261205)
      const payloadBase = {
        user_id: input.userId.trim(),
        bio: bioLimpia,
        area_principal: areaPrincipal,
        areas_certificadas: areasHomologadas,
        instrumentos: areasHomologadas,
        modalidades: ['online_en_vivo'],
        nivel_docente: nivelLimpio,
        verificado_fundaoboe: true,
      };
      const retryBase = await supabase
        .from('perfiles_profesores')
        .upsert([payloadBase], { onConflict: 'user_id' })
        .select('*')
        .single();
      data = retryBase.data;
      error = retryBase.error;
      if (!error) {
        avisoCompatibilidad =
          'Se guardaron tu biografía y cátedras. Para persistir trayectoria y enlaces multimedia en Supabase, aplica la migración 20261206_v5_muro_publico_artista.sql.';
      }
    }
  }

  if (error || !data) {
    const err = new Error(
      'No se pudo guardar tu Muro Público del Artista en Supabase. Verifica tu sesión e intenta de nuevo.'
    );
    logger.error({
      flow: 'artist_wall',
      action: 'guardar_muro_publico_artista',
      correlationId,
      actorRole: 'docente',
      status: 'error',
      durationMs: Date.now() - startedAt,
      metadata: { userId: input.userId },
      error: error || err,
      errorCode: 'ARTIST_WALL_SAVE_FAILED',
    });
    throw err;
  }

  const perfil = mapearFilaADocenteCatalogo({
    ...(data as unknown as PerfilProfesorJoinRow),
    nombre_publico:
      (data as Record<string, unknown>).nombre_publico
        ? String((data as Record<string, unknown>).nombre_publico)
        : nombrePublicoLimpio,
    trayectoria:
      (data as Record<string, unknown>).trayectoria !== undefined
        ? String((data as Record<string, unknown>).trayectoria ?? '')
        : trayectoriaLimpia,
    muestras_multimedia:
      (data as Record<string, unknown>).muestras_multimedia !== undefined
        ? (data as Record<string, unknown>).muestras_multimedia
        : muestrasValidadas,
    muro_publico:
      (data as Record<string, unknown>).muro_publico !== undefined
        ? Boolean((data as Record<string, unknown>).muro_publico)
        : muroPublicoValor,
  });

  logger.info({
    flow: 'artist_wall',
    action: 'guardar_muro_publico_artista',
    correlationId,
    actorRole: 'docente',
    status: 'ok',
    durationMs: Date.now() - startedAt,
    metadata: {
      userId: input.userId,
      totalAreas: areasHomologadas.length,
      totalMuestras: muestrasValidadas.length,
      compatFallback: Boolean(avisoCompatibilidad),
    },
  });

  return { perfil, avisoCompatibilidad };
}
