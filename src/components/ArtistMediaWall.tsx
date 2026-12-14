// src/components/ArtistMediaWall.tsx
/**
 * Muro Público del Artista — Vitrina de Trayectoria y Muestras de Audio/Video (ATRIL v5.0).
 * Principios UX aplicados:
 * - Baja carga cognitiva y escaneabilidad móvil (tarjetas sobrias, 1 acción clara por muestra).
 * - Sin incrustar iframes pesados durante el scroll: miniatura ligera para YouTube con
 *   reproducción bajo demanda o apertura segura en la plataforma oficial.
 * - Solo acepta URLs HTTPS validadas por la lista blanca de plataformas musicales/audiovisuales.
 */
import React, { useState } from 'react';
import {
  Image,
  Linking,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import THEME, { LAYOUT, RADII, SHADOWS } from '../constants/theme';
import {
  MuestraMultimediaArtista,
  PlataformaMultimedia,
} from '../types/atril.types';
import { extraerYoutubeVideoId, validarUrlMuestraMultimedia } from '../lib/validation';
import AppIcon from './AppIcon';

export interface ArtistMediaWallProps {
  trayectoria?: string;
  muestras: MuestraMultimediaArtista[];
  /** En modo edición permite eliminar muestras directamente */
  onRemoveMuestra?: (muestra: MuestraMultimediaArtista) => void;
  /** Oculta el aviso vacío si no hay trayectoria ni muestras */
  hideWhenEmpty?: boolean;
}

const ETIQUETA_PLATAFORMA: Record<PlataformaMultimedia, string> = {
  youtube: 'YouTube',
  vimeo: 'Vimeo',
  soundcloud: 'SoundCloud',
  spotify: 'Spotify',
  google_drive: 'Google Drive',
};

export default function ArtistMediaWall({
  trayectoria,
  muestras,
  onRemoveMuestra,
  hideWhenEmpty = false,
}: ArtistMediaWallProps) {
  const [reproduciendoId, setReproduciendoId] = useState<string | null>(null);
  const trayectoriaLimpia = (trayectoria || '').trim();
  const tieneContenido = trayectoriaLimpia.length > 0 || muestras.length > 0;

  if (!tieneContenido && hideWhenEmpty) {
    return null;
  }

  const abrirEnlaceSeguro = (url: string) => {
    const check = validarUrlMuestraMultimedia(url);
    if (!check.valida || !check.urlNormalizada) return;
    Linking.openURL(check.urlNormalizada).catch(() => undefined);
  };

  return (
    <View style={styles.wrapper}>
      {trayectoriaLimpia.length > 0 && (
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <AppIcon name="award" size={16} color={THEME.primary} />
            <Text style={styles.sectionTitle}>Trayectoria artística y docente</Text>
          </View>
          <Text style={styles.bodyText}>{trayectoriaLimpia}</Text>
        </View>
      )}

      <View style={styles.sectionBlock}>
        <View style={styles.sectionHeader}>
          <AppIcon name="video" size={16} color={THEME.primary} />
          <Text style={styles.sectionTitle}>
            Muestras de audio y video ({muestras.length})
          </Text>
        </View>

        {muestras.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>
              Este artista aún no ha publicado muestras de audio o video en su muro.
            </Text>
          </View>
        ) : (
          <View style={styles.list}>
            {muestras.map((m) => {
              const youtubeId =
                m.plataforma === 'youtube' ? extraerYoutubeVideoId(m.url) : null;
              const activoEmbed =
                Platform.OS === 'web' && youtubeId && reproduciendoId === m.id;

              return (
                <View key={m.id} style={styles.mediaCard}>
                  {/* Vista previa ligera bajo demanda para YouTube */}
                  {youtubeId && (
                    <View style={styles.previewBox}>
                      {activoEmbed ? (
                        <View style={styles.iframeWrap}>
                          {React.createElement('iframe', {
                            src: `https://www.youtube-nocookie.com/embed/${youtubeId}?rel=0`,
                            title: m.titulo,
                            style: {
                              width: '100%',
                              height: '100%',
                              border: 0,
                              borderRadius: 8,
                            },
                            allow:
                              'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture',
                            allowFullScreen: true,
                          })}
                        </View>
                      ) : (
                        <TouchableOpacity
                          style={styles.thumbBtn}
                          onPress={() => {
                            if (Platform.OS === 'web') {
                              setReproduciendoId(m.id);
                            } else {
                              abrirEnlaceSeguro(m.url);
                            }
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={`Reproducir muestra ${m.titulo}`}
                        >
                          <Image
                            source={{
                              uri: `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`,
                            }}
                            alt={`Miniatura de ${m.titulo}`}
                            accessibilityLabel={`Miniatura de ${m.titulo}`}
                            style={styles.thumbImg}
                            resizeMode="cover"
                          />
                          <View style={styles.playOverlay}>
                            <View style={styles.playCircle}>
                              <AppIcon name="play" size={20} color={THEME.surface} filled />
                            </View>
                          </View>
                        </TouchableOpacity>
                      )}
                    </View>
                  )}

                  <View style={styles.mediaInfo}>
                    <View style={styles.pillRow}>
                      <View style={styles.typePill}>
                        <AppIcon
                          name={m.tipo === 'audio' ? 'headphones' : 'video'}
                          size={12}
                          color={THEME.primary}
                        />
                        <Text style={styles.typePillText}>
                          {m.tipo === 'audio' ? 'Audio' : 'Video'}
                        </Text>
                      </View>
                      <View style={styles.platformPill}>
                        <Text style={styles.platformPillText}>
                          {ETIQUETA_PLATAFORMA[m.plataforma]}
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.mediaTitle}>{m.titulo}</Text>
                    {m.descripcion ? (
                      <Text style={styles.mediaDesc}>{m.descripcion}</Text>
                    ) : null}

                    <View style={styles.actionsRow}>
                      <TouchableOpacity
                        style={styles.openBtn}
                        onPress={() => abrirEnlaceSeguro(m.url)}
                        accessibilityRole="link"
                        accessibilityLabel={`Abrir ${m.titulo} en ${ETIQUETA_PLATAFORMA[m.plataforma]}`}
                      >
                        <AppIcon name="external" size={14} color={THEME.primary} />
                        <Text style={styles.openBtnText}>
                          Abrir en {ETIQUETA_PLATAFORMA[m.plataforma]}
                        </Text>
                      </TouchableOpacity>

                      {onRemoveMuestra ? (
                        <TouchableOpacity
                          style={styles.removeBtn}
                          onPress={() => onRemoveMuestra(m)}
                          accessibilityRole="button"
                          accessibilityLabel={`Eliminar muestra ${m.titulo}`}
                        >
                          <AppIcon name="trash" size={14} color={THEME.dangerText} />
                          <Text style={styles.removeBtnText}>Quitar</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 14,
  },
  sectionBlock: {
    backgroundColor: THEME.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    padding: 16,
    ...SHADOWS.card,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: THEME.textTitle,
  },
  bodyText: {
    fontSize: 14,
    color: THEME.textBody,
    lineHeight: 21,
  },
  emptyBox: {
    backgroundColor: THEME.background,
    borderRadius: RADII.md,
    padding: 12,
    borderWidth: 1,
    borderColor: THEME.borderSoft,
  },
  emptyText: {
    fontSize: 13,
    color: THEME.textMuted,
    lineHeight: 19,
  },
  list: {
    gap: 12,
  },
  mediaCard: {
    backgroundColor: THEME.background,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    overflow: 'hidden',
  },
  previewBox: {
    width: '100%',
    aspectRatio: 16 / 9,
    maxHeight: 230,
    backgroundColor: THEME.navy,
  },
  iframeWrap: {
    width: '100%',
    height: '100%',
  },
  thumbBtn: {
    width: '100%',
    height: '100%',
    position: 'relative',
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },
  playOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(13, 30, 58, 0.32)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: THEME.navy,
    borderWidth: 2,
    borderColor: THEME.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaInfo: {
    padding: 12,
    gap: 6,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    alignItems: 'center',
  },
  typePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: THEME.surfaceSub,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
  },
  typePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: THEME.primary,
  },
  platformPill: {
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
  },
  platformPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: THEME.textMuted,
  },
  mediaTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: THEME.textTitle,
  },
  mediaDesc: {
    fontSize: 13,
    color: THEME.textMuted,
    lineHeight: 19,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 4,
  },
  openBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: LAYOUT.minTapTarget,
    paddingHorizontal: 10,
    borderRadius: RADII.sm,
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.borderUi,
  },
  openBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: THEME.primary,
  },
  removeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: LAYOUT.minTapTarget,
    paddingHorizontal: 10,
    borderRadius: RADII.sm,
    backgroundColor: THEME.dangerTint,
  },
  removeBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: THEME.dangerText,
  },
});
