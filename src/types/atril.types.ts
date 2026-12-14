// src/types/atril.types.ts
/**
 * Tipos de dominio activos de ATRIL v5.0 (Fundaoboe — 100 % Online).
 * Limpiado de tipos legados de billetera/escrow/abonos (CLN-01).
 */

export type EstadoVerificacion = 'pendiente' | 'verificado' | 'suspendido';

export type RolV5 = 'estudiante' | 'docente' | 'admin';

export type RolAtril =
  | 'alumno_tutor'
  | 'profesor_docente'
  | 'representante'
  | RolV5;

export type ModalidadImparticion = 'online_en_vivo';
export type ModalidadClase = ModalidadImparticion;

export type NivelMusical = 'iniciacion' | 'intermedio' | 'avanzado' | 'audicion_sinfonica';

export type TipoEstudiante = 'apoderado' | 'estudiante_adulto';

export type TipoDocumentoIdentidad = 'cedula_v' | 'cedula_e' | 'pasaporte';

export interface Usuario {
  id: string;
  email: string;
  rol: RolAtril;
  rol_v5?: RolV5;
  estado_verificacion: EstadoVerificacion;
  tipo_estudiante?: TipoEstudiante | null;
  cedula_identidad: string;
  nombre_completo: string;
  telefono: string | null;
  es_menor?: boolean;
  nombre_representante?: string | null;
  cedula_representante?: string | null;
  area_docente?: string | null;
  created_at?: string;
}

export type TipoMuestraMultimedia = 'video' | 'audio';

export type PlataformaMultimedia =
  | 'youtube'
  | 'vimeo'
  | 'soundcloud'
  | 'spotify'
  | 'google_drive';

export interface MuestraMultimediaArtista {
  id: string;
  titulo: string;
  tipo: TipoMuestraMultimedia;
  url: string;
  plataforma: PlataformaMultimedia;
  descripcion?: string;
}

export interface PerfilProfesor {
  id: string;
  user_id: string;
  nombre_publico?: string | null;
  bio: string;
  trayectoria?: string | null;
  area_principal?: string;
  areas_certificadas?: string[];
  instrumentos: string[];
  modalidades: ModalidadImparticion[];
  verificado_fundaoboe: boolean;
  muro_publico?: boolean | null;
  nivel_docente?: string;
  muestras_multimedia?: MuestraMultimediaArtista[] | null;
  created_at?: string;
}

/**
 * Vista académica y artística pública de un docente en el directorio y Muro Público del Artista v5.0
 * (100 % online, sin exposición de datos privados ni campos comerciales).
 */
export interface DocenteCatalogoItem {
  id: string;
  profesor_id: string;
  nombre: string;
  bio: string;
  trayectoria: string;
  areaPrincipal: string;
  areasCertificadas: string[];
  instrumentos: string[];
  modalidades: ModalidadClase[];
  nivel_docente: string;
  muestrasMultimedia: MuestraMultimediaArtista[];
  verificado_fundaoboe: boolean;
  muroPublico?: boolean;
  /** True solo cuando el perfil proviene del respaldo demostrativo (sin fila real en Supabase) */
  esDemo?: boolean;
}

export interface ActualizarMuroArtistaInput {
  userId: string;
  nombrePublico: string;
  bio: string;
  trayectoria: string;
  areaPrincipal: string;
  areasCertificadas: string[];
  nivelDocente?: string;
  muestrasMultimedia: MuestraMultimediaArtista[];
  muroPublico?: boolean;
}

export interface ConversacionRow {
  id: string;
  alumno_id: string;
  profesor_id: string;
  area_interes: string | null;
  nombre_alumno?: string;
  nombre_profesor?: string;
  ultimo_mensaje?: string | null;
  created_at: string;
  updated_at: string;
}

export interface MensajeRow {
  id: string;
  conversacion_id: string;
  remitente_id: string;
  nombre_remitente?: string;
  contenido: string;
  leido: boolean;
  created_at: string;
}

export interface ResenaProfesorRow {
  id: string;
  profesor_id: string;
  alumno_id: string;
  nombre_alumno: string;
  area_catedra: string;
  calificacion: number;
  comentario: string;
  created_at: string;
}

export interface ResumenValoracionDocente {
  profesor_id: string;
  promedio: number;
  totalResenas: number;
  distribucion: Record<1 | 2 | 3 | 4 | 5, number>;
}

export interface CrearResenaInput {
  profesorId: string;
  alumnoId: string;
  nombreAlumno: string;
  esMenorAlumno?: boolean;
  areaCatedra: string;
  calificacion: number;
  comentario: string;
}

export interface FiltrosCatalogoDocentes {
  modalidad?: ModalidadClase;
  area?: string;
  instrumento?: string;
  soloMuroPublico?: boolean;
  limit?: number;
  offset?: number;
}
