// src/screens/TeacherDetailScreen.tsx
/**
 * Ficha Académica de Docente — ATRIL v5.0 (UX-03, UX-06, ROB-02, SEG-05).
 * - Un solo CTA primario: "Iniciar chat con el profesor".
 * - "Calificar clase" en variante secundaria dentro de TeacherReviewsSection.
 * - Modalidad 100 % online limpia (sin referencias presenciales ni tarifas).
 */
import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import THEME, { LAYOUT, RADII, SHADOWS } from '../constants/theme';
import TeacherReviewsSection from '../components/TeacherReviewsSection';
import CursosPanel from '../components/CursosPanel';
import ArtistMediaWall from '../components/ArtistMediaWall';
import AppButton from '../components/AppButton';
import AppIcon from '../components/AppIcon';
import { obtenerOCrearConversacion } from '../services/chatService';
import {
  ConversacionRow,
  DocenteCatalogoItem,
  ResumenValoracionDocente,
} from '../types/atril.types';

export interface TeacherDetailScreenProps {
  docente: DocenteCatalogoItem;
  alumnoId: string;
  nombreAlumno: string;
  esMenorAlumno?: boolean;
  isFollowing?: boolean;
  togglingFollow?: boolean;
  onToggleFollow?: (profesorId: string) => void | Promise<void>;
  onBack: () => void;
  onOpenChatRoom: (conversacion: ConversacionRow) => void;
}

function obtenerIniciales(nombre: string): string {
  const limpio = nombre.replace(/^(Prof\.?|Mtro\.?)\s*/i, '').trim();
  const partes = limpio.split(/\s+/);
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0] ?? ''}${partes[1][0] ?? ''}`.toUpperCase();
}

export default function TeacherDetailScreen({
  docente,
  alumnoId,
  nombreAlumno,
  esMenorAlumno = false,
  isFollowing = false,
  togglingFollow = false,
  onToggleFollow,
  onBack,
  onOpenChatRoom,
}: TeacherDetailScreenProps) {
  const areasDisponibles =
    docente.areasCertificadas.length > 0
      ? docente.areasCertificadas
      : [docente.areaPrincipal];

  const [areaSeleccionada, setAreaSeleccionada] = useState<string>(areasDisponibles[0]);
  const [iniciandoChat, setIniciandoChat] = useState<boolean>(false);
  const [errorChat, setErrorChat] = useState<string | null>(null);
  const [resumenValoracion, setResumenValoracion] =
    useState<ResumenValoracionDocente | null>(null);

  const iniciales = obtenerIniciales(docente.nombre);

  const handleIniciarChat = async () => {
    if (iniciandoChat) return;
    setIniciandoChat(true);
    setErrorChat(null);
    try {
      const conv = await obtenerOCrearConversacion(
        alumnoId,
        docente.profesor_id,
        areaSeleccionada,
        {
          nombreAlumno,
          nombreProfesor: docente.nombre,
        }
      );
      onOpenChatRoom(conv);
    } catch (err) {
      setErrorChat(
        err instanceof Error
          ? err.message
          : 'No se pudo iniciar el chat en este momento. Intenta de nuevo.'
      );
    } finally {
      setIniciandoChat(false);
    }
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={styles.backBtn}
        onPress={onBack}
        accessibilityRole="button"
        accessibilityLabel="Volver al directorio de profesores"
      >
        <AppIcon name="back" size={16} color={THEME.primary} />
        <Text style={styles.backText}>Volver al directorio</Text>
      </TouchableOpacity>

      {/* Hero del Docente */}
      <View style={styles.heroCard}>
        <View style={styles.topBadgeRow}>
          <View style={styles.verifiedBadge}>
            <AppIcon name="shield" size={13} color={THEME.gold} />
            <Text style={styles.verifiedText}>
              {docente.esDemo
                ? 'Perfil de demostración · Fundaoboe'
                : 'Docente verificado · Fundaoboe'}
            </Text>
          </View>
          {resumenValoracion && resumenValoracion.totalResenas > 0 && (
            <View style={styles.ratingHeroPill}>
              <AppIcon name="starFilled" size={13} color={THEME.gold} />
              <Text style={styles.ratingHeroText}>
                {resumenValoracion.promedio.toFixed(1)} ({resumenValoracion.totalResenas})
              </Text>
            </View>
          )}
        </View>

        <View style={styles.heroHeader}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{iniciales}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.teacherName}>{docente.nombre}</Text>
            <Text style={styles.teacherLevel}>{docente.nivel_docente}</Text>
          </View>
        </View>

        {onToggleFollow && (
          <View style={styles.heroFollowRow}>
            <TouchableOpacity
              style={[
                styles.heroFollowBtn,
                isFollowing && styles.heroFollowBtnActive,
                togglingFollow && { opacity: 0.6 },
              ]}
              disabled={togglingFollow}
              onPress={() => onToggleFollow(docente.profesor_id)}
              accessibilityRole="button"
              accessibilityLabel={
                isFollowing
                  ? `Dejar de seguir a ${docente.nombre}`
                  : `Seguir a ${docente.nombre}`
              }
            >
              <AppIcon
                name={isFollowing ? 'heartFilled' : 'heart'}
                size={14}
                color={isFollowing ? THEME.navy : THEME.gold}
              />
              <Text
                style={[
                  styles.heroFollowText,
                  isFollowing && styles.heroFollowTextActive,
                ]}
              >
                {isFollowing ? 'Siguiendo a este artista' : 'Seguir artista en mi Muro'}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Biografía y Cátedras */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Biografía y enfoque pedagógico</Text>
        <Text style={styles.bioText}>{docente.bio}</Text>

        <Text style={[styles.cardTitle, { marginTop: 16 }]}>
          Selecciona la cátedra de interés
        </Text>
        <View style={styles.chipsWrap}>
          {areasDisponibles.map((area) => {
            const active = area === areaSeleccionada;
            return (
              <TouchableOpacity
                key={area}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setAreaSeleccionada(area)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {area}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.privacyNotice}>
          <AppIcon name="lock" size={15} color={THEME.primary} />
          <Text style={styles.privacyNoticeText}>
            Por seguridad, el correo, teléfono y cédula del profesor se mantienen privados. Toda la
            coordinación se realiza por el chat interno de ATRIL.
          </Text>
        </View>

        {errorChat ? (
          <View style={styles.errorBanner} accessibilityRole="alert">
            <Text style={styles.errorBannerText}>{errorChat}</Text>
          </View>
        ) : null}

        {docente.esDemo ? (
          <View style={styles.demoNotice}>
            <AppIcon name="info" size={15} color={THEME.warnText} />
            <Text style={styles.demoNoticeText}>
              Este es un perfil de demostración mientras se acreditan profesores reales en Supabase.
              Para probar el chat en vivo, registra y aprueba una cuenta con rol Profesor.
            </Text>
          </View>
        ) : (
          <AppButton
            label="Iniciar chat con el profesor"
            variant="primary"
            icon="chat"
            fullWidth
            loading={iniciandoChat}
            loadingLabel="Abriendo conversación..."
            onPress={handleIniciarChat}
            style={{ marginTop: 14 }}
          />
        )}
      </View>

      {/* Muro Público del Artista: Trayectoria y Muestras Multimedia */}
      <View style={{ marginTop: 14 }}>
        <ArtistMediaWall
          trayectoria={docente.trayectoria}
          muestras={docente.muestrasMultimedia || []}
        />
      </View>

      <CursosPanel profesorId={docente.profesor_id} />

      <TeacherReviewsSection
        profesorId={docente.profesor_id}
        nombreProfesor={docente.nombre}
        areasDisponibles={areasDisponibles}
        allowSubmit
        alumnoId={alumnoId}
        nombreAlumno={nombreAlumno}
        esMenorAlumno={esMenorAlumno}
        onResumenChange={setResumenValoracion}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 16,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: LAYOUT.minTapTarget,
    alignSelf: 'flex-start',
    marginBottom: 8,
  },
  backText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: THEME.primary,
  },
  heroCard: {
    backgroundColor: THEME.navy,
    borderRadius: RADII.lg,
    padding: 18,
    marginBottom: 14,
    ...SHADOWS.card,
  },
  topBadgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 14,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: THEME.navySurface,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.sm,
  },
  verifiedText: {
    color: THEME.gold,
    fontSize: 11.5,
    fontWeight: '600',
  },
  ratingHeroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: THEME.navySurface,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
  },
  ratingHeroText: {
    color: THEME.surface,
    fontSize: 12,
    fontWeight: '700',
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: RADII.md,
    backgroundColor: THEME.primary,
    borderWidth: 1.5,
    borderColor: THEME.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: THEME.surface,
    fontSize: 19,
    fontWeight: '700',
  },
  teacherName: {
    color: THEME.surface,
    fontSize: 19,
    fontWeight: '700',
    marginBottom: 3,
  },
  teacherLevel: {
    color: THEME.surfaceSub,
    fontSize: 13,
    fontWeight: '500',
  },
  modalityText: {
    color: THEME.gold,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
  },
  heroFollowRow: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: THEME.navySurface,
    flexDirection: 'row',
  },
  heroFollowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: THEME.gold,
    backgroundColor: THEME.navySurface,
  },
  heroFollowBtnActive: {
    backgroundColor: THEME.gold,
    borderColor: THEME.gold,
  },
  heroFollowText: {
    fontSize: 13,
    fontWeight: '700',
    color: THEME.gold,
  },
  heroFollowTextActive: {
    color: THEME.navy,
  },
  card: {
    backgroundColor: THEME.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    padding: 16,
    ...SHADOWS.card,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: THEME.textTitle,
    marginBottom: 8,
  },
  bioText: {
    fontSize: 14,
    color: THEME.textBody,
    lineHeight: 21,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    backgroundColor: THEME.background,
    borderWidth: 1,
    borderColor: THEME.borderUi,
  },
  chipActive: {
    backgroundColor: THEME.primary,
    borderColor: THEME.primary,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.textBody,
  },
  chipTextActive: {
    color: THEME.surface,
  },
  privacyNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: THEME.surfaceSub,
    borderRadius: RADII.md,
    padding: 12,
    marginTop: 14,
  },
  privacyNoticeText: {
    flex: 1,
    fontSize: 12.5,
    color: THEME.textMuted,
    lineHeight: 18,
  },
  errorBanner: {
    backgroundColor: THEME.dangerTint,
    borderRadius: RADII.sm,
    padding: 10,
    marginTop: 12,
  },
  errorBannerText: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.dangerText,
  },
  demoNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: THEME.warnTint,
    borderRadius: RADII.md,
    padding: 12,
    marginTop: 14,
  },
  demoNoticeText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    color: THEME.warnText,
    lineHeight: 18,
  },
});
