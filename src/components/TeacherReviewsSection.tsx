// src/components/TeacherReviewsSection.tsx
/**
 * Sección de Reseñas y Valoraciones (US-06) — ATRIL v5.0
 * Pulida (SEG-05, ROB-02, UX-02, UX-03, UX-04, UX-06):
 * - Reutiliza `ReviewFormCard` compartido (sin duplicación con ChatRoomScreen).
 * - Botón `Calificar clase` en variante `secondary` para no competir con `Iniciar chat`.
 * - No sobrescribe el borrador del usuario si llega un evento Realtime mientras escribe.
 * - Muestra SkeletonLoader, estado de error con `Reintentar` y empty state claro.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  LayoutAnimation,
  Platform,
  StyleSheet,
  Text,
  UIManager,
  View,
} from 'react-native';
import THEME, { RADII, SHADOWS } from '../constants/theme';
import {
  calcularResumenValoracion,
  crearOActualizarResena,
  listarResenasDocente,
  suscribirResenasDocente,
} from '../services/reviewService';
import {
  ResenaProfesorRow,
  ResumenValoracionDocente,
} from '../types/atril.types';
import AppButton from './AppButton';
import AppIcon from './AppIcon';
import ReviewFormCard from './ReviewFormCard';
import SkeletonCardList from './SkeletonLoader';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

export interface TeacherReviewsSectionProps {
  profesorId: string;
  nombreProfesor: string;
  areasDisponibles: string[];
  allowSubmit?: boolean;
  alumnoId?: string;
  nombreAlumno?: string;
  esMenorAlumno?: boolean;
  onResumenChange?: (resumen: ResumenValoracionDocente) => void;
}

function formatearFechaCorta(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Reciente';
    return d.toLocaleDateString('es-VE', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return 'Reciente';
  }
}

export default function TeacherReviewsSection({
  profesorId,
  nombreProfesor,
  areasDisponibles,
  allowSubmit = false,
  alumnoId,
  nombreAlumno,
  esMenorAlumno = false,
  onResumenChange,
}: TeacherReviewsSectionProps) {
  const [resenas, setResenas] = useState<ResenaProfesorRow[]>([]);
  const [cargando, setCargando] = useState<boolean>(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [mostrarFormulario, setMostrarFormulario] = useState<boolean>(false);

  const [calificacion, setCalificacion] = useState<number>(5);
  const [comentario, setComentario] = useState<string>('');
  const [areaSeleccionada, setAreaSeleccionada] = useState<string>(
    areasDisponibles[0] || 'Oboe Sinfónico'
  );
  const [enviando, setEnviando] = useState<boolean>(false);
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);

  const editandoRef = useRef(false);
  editandoRef.current = mostrarFormulario;

  const resumen = calcularResumenValoracion(profesorId, resenas);
  const resenaPropia = alumnoId
    ? resenas.find((r) => r.alumno_id === alumnoId)
    : undefined;

  const cargarResenas = useCallback(
    async (silencioso = false) => {
      if (!silencioso) setCargando(true);
      setErrorCarga(null);
      try {
        const lista = await listarResenasDocente(profesorId);
        setResenas(lista);
        onResumenChange?.(calcularResumenValoracion(profesorId, lista));

        // ROB-02: No pisar lo que el estudiante esté escribiendo mientras el formulario está abierto
        if (alumnoId && !editandoRef.current) {
          const mia = lista.find((r) => r.alumno_id === alumnoId);
          if (mia) {
            setCalificacion(mia.calificacion);
            setComentario(mia.comentario);
            setAreaSeleccionada(mia.area_catedra || areasDisponibles[0] || 'Oboe Sinfónico');
          }
        }
      } catch (err) {
        setErrorCarga(
          err instanceof Error
            ? err.message
            : 'No se pudieron cargar las reseñas en este momento.'
        );
      } finally {
        setCargando(false);
      }
    },
    [profesorId, alumnoId, areasDisponibles, onResumenChange]
  );

  useEffect(() => {
    cargarResenas();
    const unsub = suscribirResenasDocente(profesorId, () => {
      cargarResenas(true);
    });
    return () => unsub();
  }, [profesorId, cargarResenas]);

  const toggleFormulario = (abrir: boolean) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setErrorForm(null);
    if (abrir && resenaPropia) {
      setCalificacion(resenaPropia.calificacion);
      setComentario(resenaPropia.comentario);
      setAreaSeleccionada(resenaPropia.area_catedra || areasDisponibles[0] || 'Oboe Sinfónico');
    }
    setMostrarFormulario(abrir);
  };

  const handlePublicar = async () => {
    if (!alumnoId || enviando) return;
    setErrorForm(null);
    setMensajeExito(null);
    setEnviando(true);
    try {
      await crearOActualizarResena({
        profesorId,
        alumnoId,
        nombreAlumno: nombreAlumno || 'Estudiante Verificado',
        esMenorAlumno,
        areaCatedra: areaSeleccionada,
        calificacion,
        comentario,
      });
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setMostrarFormulario(false);
      setMensajeExito(
        resenaPropia
          ? 'Tu valoración fue actualizada correctamente.'
          : 'Tu reseña ya está publicada en el perfil del profesor.'
      );
      await cargarResenas(true);
    } catch (err) {
      setErrorForm(
        err instanceof Error ? err.message : 'No se pudo publicar tu reseña.'
      );
    } finally {
      setEnviando(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>Reseñas y valoraciones</Text>
        <Text style={styles.countCaption}>
          {resumen.totalResenas}{' '}
          {resumen.totalResenas === 1 ? 'valoración' : 'valoraciones'}
        </Text>
      </View>

      {/* Resumen numérico */}
      <View style={styles.summaryBox}>
        <View style={styles.scoreCol}>
          <Text style={styles.scoreBig}>
            {resumen.totalResenas > 0 ? resumen.promedio.toFixed(1) : '—'}
          </Text>
          <View style={styles.starsMiniRow}>
            {[1, 2, 3, 4, 5].map((n) => (
              <AppIcon
                key={n}
                name={n <= Math.round(resumen.promedio) ? 'starFilled' : 'star'}
                size={14}
                color={THEME.gold}
              />
            ))}
          </View>
          <Text style={styles.scoreSub}>
            {resumen.totalResenas > 0 ? 'Promedio verificado' : 'Sin valoraciones aún'}
          </Text>
        </View>

        <View style={styles.barsCol}>
          {([5, 4, 3, 2, 1] as const).map((estrella) => {
            const cant = resumen.distribucion[estrella];
            const pct =
              resumen.totalResenas > 0 ? Math.round((cant / resumen.totalResenas) * 100) : 0;
            return (
              <View key={estrella} style={styles.barRow}>
                <Text style={styles.barLabel}>{estrella}★</Text>
                <View style={styles.barTrack}>
                  <View style={[styles.barFill, { width: `${pct}%` }]} />
                </View>
                <Text style={styles.barCount}>{cant}</Text>
              </View>
            );
          })}
        </View>
      </View>

      {mensajeExito ? (
        <View style={styles.successBanner} accessibilityRole="alert">
          <AppIcon name="check" size={16} color={THEME.successText} />
          <Text style={styles.successBannerText}>{mensajeExito}</Text>
        </View>
      ) : null}

      {/* Acción secundaria para calificar (no compite con Iniciar chat) */}
      {allowSubmit && alumnoId && !mostrarFormulario && (
        <AppButton
          label={resenaPropia ? 'Editar mi reseña' : 'Calificar clase'}
          variant="secondary"
          icon="star"
          fullWidth
          onPress={() => toggleFormulario(true)}
          style={{ marginBottom: 14 }}
        />
      )}

      {allowSubmit && alumnoId && mostrarFormulario && (
        <View style={{ marginBottom: 14 }}>
          <ReviewFormCard
            title={
              resenaPropia
                ? `Editar reseña para ${nombreProfesor}`
                : `Calificar a ${nombreProfesor}`
            }
            calificacion={calificacion}
            comentario={comentario}
            areaSeleccionada={areaSeleccionada}
            areasDisponibles={areasDisponibles}
            enviando={enviando}
            errorTexto={errorForm}
            submitLabel={resenaPropia ? 'Guardar cambios' : 'Publicar reseña'}
            onChangeCalificacion={setCalificacion}
            onChangeComentario={(t) => {
              setComentario(t);
              if (errorForm) setErrorForm(null);
            }}
            onChangeArea={setAreaSeleccionada}
            onSubmit={handlePublicar}
            onCancel={() => toggleFormulario(false)}
          />
        </View>
      )}

      {cargando ? (
        <SkeletonCardList count={2} compact />
      ) : errorCarga ? (
        <View style={styles.errorBox} accessibilityRole="alert">
          <Text style={styles.errorBoxText}>{errorCarga}</Text>
          <AppButton
            label="Reintentar"
            variant="secondary"
            icon="refresh"
            compact
            onPress={() => cargarResenas()}
          />
        </View>
      ) : resenas.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>Aún no hay reseñas para este profesor</Text>
          <Text style={styles.emptySub}>
            {allowSubmit
              ? 'Cuando termines tu clase online, comparte tu valoración para ayudar a otros estudiantes.'
              : 'Aquí aparecerán las calificaciones y comentarios verificados de tus estudiantes.'}
          </Text>
        </View>
      ) : (
        <View style={styles.list}>
          {resenas.map((r) => {
            const esMia = alumnoId && r.alumno_id === alumnoId;
            return (
              <View
                key={r.id}
                style={[styles.reviewItem, esMia && styles.reviewItemOwn]}
              >
                <View style={styles.reviewTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.reviewAuthor}>
                      {r.nombre_alumno}
                      {esMia ? ' (Tu reseña)' : ''}
                    </Text>
                    <Text style={styles.reviewMeta}>
                      {r.area_catedra} · {formatearFechaCorta(r.created_at)}
                    </Text>
                  </View>
                  <View style={styles.reviewStarsBadge}>
                    <AppIcon name="starFilled" size={13} color="#D97706" />
                    <Text style={styles.reviewStarsText}>{r.calificacion}.0</Text>
                  </View>
                </View>
                <Text style={styles.reviewComment}>{r.comentario}</Text>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: THEME.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    padding: 16,
    marginTop: 14,
    ...SHADOWS.card,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: THEME.textTitle,
  },
  countCaption: {
    fontSize: 12.5,
    fontWeight: '600',
    color: THEME.textMuted,
  },
  summaryBox: {
    flexDirection: 'row',
    backgroundColor: THEME.navy,
    borderRadius: RADII.md,
    padding: 14,
    marginBottom: 14,
    gap: 14,
    alignItems: 'center',
  },
  scoreCol: {
    width: 100,
    alignItems: 'center',
  },
  scoreBig: {
    fontSize: 28,
    fontWeight: '700',
    color: THEME.surface,
  },
  starsMiniRow: {
    flexDirection: 'row',
    gap: 2,
    marginVertical: 4,
  },
  scoreSub: {
    fontSize: 11,
    color: THEME.surfaceSub,
    textAlign: 'center',
  },
  barsCol: {
    flex: 1,
    gap: 5,
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  barLabel: {
    width: 24,
    fontSize: 11.5,
    fontWeight: '600',
    color: THEME.surfaceSub,
  },
  barTrack: {
    flex: 1,
    height: 7,
    borderRadius: RADII.pill,
    backgroundColor: THEME.navySurface,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    backgroundColor: THEME.gold,
    borderRadius: RADII.pill,
  },
  barCount: {
    width: 20,
    textAlign: 'right',
    fontSize: 11.5,
    fontWeight: '600',
    color: THEME.surfaceSub,
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: THEME.successTint,
    borderRadius: RADII.sm,
    padding: 10,
    marginBottom: 12,
  },
  successBannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: THEME.successText,
  },
  errorBox: {
    backgroundColor: THEME.dangerTint,
    borderRadius: RADII.md,
    padding: 14,
    gap: 10,
    alignItems: 'flex-start',
  },
  errorBoxText: {
    fontSize: 13,
    color: THEME.dangerText,
    fontWeight: '500',
  },
  emptyBox: {
    backgroundColor: THEME.background,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: THEME.borderSoft,
    padding: 16,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: THEME.textTitle,
    marginBottom: 4,
  },
  emptySub: {
    fontSize: 13,
    color: THEME.textMuted,
    lineHeight: 19,
  },
  list: {
    gap: 10,
  },
  reviewItem: {
    backgroundColor: THEME.background,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: THEME.borderSoft,
    padding: 12,
  },
  reviewItemOwn: {
    backgroundColor: THEME.surfaceSub,
    borderColor: THEME.primary,
  },
  reviewTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 6,
  },
  reviewAuthor: {
    fontSize: 13.5,
    fontWeight: '700',
    color: THEME.textTitle,
  },
  reviewMeta: {
    fontSize: 11.5,
    color: THEME.textMuted,
    marginTop: 2,
  },
  reviewStarsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: THEME.goldSoft,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  reviewStarsText: {
    fontSize: 12,
    fontWeight: '700',
    color: THEME.warnText,
  },
  reviewComment: {
    fontSize: 13.5,
    color: THEME.textBody,
    lineHeight: 20,
  },
});
