// src/screens/ChatInboxScreen.tsx
/**
 * Bandeja de Mensajes Internos — ATRIL v5.0 (ROB-02, UX-03, UX-04, UX-06).
 * - SkeletonLoader durante carga inicial, estado de error con `Reintentar`.
 * - Empty state claro con CTA principal "Explorar profesores" (para estudiantes).
 * - Botón "Actualizar" con estado loading y protección anti doble clic.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import THEME, { RADII, SHADOWS } from '../constants/theme';
import { PerfilUsuarioAtril } from '../services/authService';
import { listarConversacionesUsuario } from '../services/chatService';
import { obtenerCatalogoDocentes } from '../services/teacherCatalogService';
import { ConversacionRow } from '../types/atril.types';
import AppButton from '../components/AppButton';
import AppIcon from '../components/AppIcon';
import SkeletonCardList from '../components/SkeletonLoader';

export interface ChatInboxScreenProps {
  usuario: PerfilUsuarioAtril;
  onOpenConversation: (conversacion: ConversacionRow) => void;
  onExploreTeachers?: () => void;
}

function formatearHora(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('es-VE', { day: '2-digit', month: 'short' });
  } catch {
    return '';
  }
}

export default function ChatInboxScreen({
  usuario,
  onOpenConversation,
  onExploreTeachers,
}: ChatInboxScreenProps) {
  const [conversaciones, setConversaciones] = useState<ConversacionRow[]>([]);
  const [nombresDocentesMap, setNombresDocentesMap] = useState<Record<string, string>>({});
  const [cargando, setCargando] = useState<boolean>(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);

  const esDocente = usuario.rol_v5 === 'docente' || usuario.rol === 'docente';

  const cargarBandeja = useCallback(async () => {
    setCargando(true);
    setErrorCarga(null);
    try {
      const [listaConv, catalogo] = await Promise.all([
        listarConversacionesUsuario(usuario.id),
        obtenerCatalogoDocentes(),
      ]);

      const mapa: Record<string, string> = {};
      catalogo.forEach((d) => {
        mapa[d.profesor_id] = d.nombre;
        mapa[d.id] = d.nombre;
      });
      setNombresDocentesMap(mapa);
      setConversaciones(listaConv);
    } catch (err) {
      setErrorCarga(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar tu bandeja de mensajes. Intenta de nuevo.'
      );
    } finally {
      setCargando(false);
    }
  }, [usuario.id]);

  useEffect(() => {
    cargarBandeja();
  }, [cargarBandeja]);

  const obtenerNombreContraparte = (conv: ConversacionRow): string => {
    if (esDocente) {
      return conv.nombre_alumno || 'Estudiante verificado';
    }
    return (
      conv.nombre_profesor ||
      nombresDocentesMap[conv.profesor_id] ||
      'Profesor verificado'
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Mensajes internos</Text>
          <Text style={styles.subtitle}>
            Coordinación directa de tus clases con cuentas verificadas por Fundaoboe.
          </Text>
        </View>
        <AppButton
          label="Actualizar"
          variant="secondary"
          icon="refresh"
          compact
          loading={cargando}
          loadingLabel="Cargando..."
          onPress={cargarBandeja}
        />
      </View>

      {cargando && conversaciones.length === 0 ? (
        <SkeletonCardList count={3} compact />
      ) : errorCarga ? (
        <View style={styles.errorCard} accessibilityRole="alert">
          <AppIcon name="alert" size={20} color={THEME.danger} />
          <Text style={styles.errorTitle}>No se pudo cargar la bandeja</Text>
          <Text style={styles.errorDesc}>{errorCarga}</Text>
          <AppButton
            label="Reintentar"
            variant="secondary"
            icon="refresh"
            compact
            onPress={cargarBandeja}
          />
        </View>
      ) : conversaciones.length === 0 ? (
        <View style={styles.emptyCard}>
          <View style={styles.emptyIconWrap}>
            <AppIcon name="chat" size={24} color={THEME.primary} />
          </View>
          <Text style={styles.emptyTitle}>Aún no tienes conversaciones activas</Text>
          <Text style={styles.emptyDesc}>
            {esDocente
              ? 'Cuando un estudiante verificado inicie contacto contigo desde el directorio, aparecerá aquí.'
              : 'Explora las 8 cátedras oficiales de Fundaoboe y abre un chat directo con el profesor de tu interés.'}
          </Text>
          {!esDocente && onExploreTeachers && (
            <AppButton
              label="Explorar profesores"
              variant="primary"
              icon="music"
              onPress={onExploreTeachers}
              style={{ marginTop: 12 }}
            />
          )}
        </View>
      ) : (
        <View style={styles.list}>
          {conversaciones.map((conv) => {
            const nombre = obtenerNombreContraparte(conv);
            return (
              <TouchableOpacity
                key={conv.id}
                style={styles.convCard}
                activeOpacity={0.82}
                onPress={() => onOpenConversation(conv)}
                accessibilityRole="button"
                accessibilityLabel={`Abrir conversación con ${nombre}`}
              >
                <View style={styles.convAvatar}>
                  <AppIcon name="chat" size={18} color={THEME.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.convTopRow}>
                    <Text style={styles.convName} numberOfLines={1}>
                      {nombre}
                    </Text>
                    <Text style={styles.convDate}>{formatearHora(conv.updated_at)}</Text>
                  </View>
                  {conv.area_interes ? (
                    <Text style={styles.convArea}>{conv.area_interes}</Text>
                  ) : null}
                  <Text style={styles.convPreview} numberOfLines={1}>
                    {conv.ultimo_mensaje || 'Toca para abrir la conversación'}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: THEME.textTitle,
  },
  subtitle: {
    fontSize: 13,
    color: THEME.textMuted,
    marginTop: 3,
    lineHeight: 18,
  },
  errorCard: {
    backgroundColor: THEME.dangerTint,
    borderRadius: RADII.lg,
    padding: 18,
    gap: 8,
    alignItems: 'flex-start',
  },
  errorTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: THEME.dangerText,
  },
  errorDesc: {
    fontSize: 13,
    color: THEME.dangerText,
    lineHeight: 19,
  },
  emptyCard: {
    backgroundColor: THEME.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    padding: 20,
    alignItems: 'flex-start',
    ...SHADOWS.subtle,
  },
  emptyIconWrap: {
    width: 44,
    height: 44,
    borderRadius: RADII.md,
    backgroundColor: THEME.surfaceSub,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: THEME.textTitle,
    marginBottom: 6,
  },
  emptyDesc: {
    fontSize: 13.5,
    color: THEME.textMuted,
    lineHeight: 20,
    maxWidth: 480,
  },
  list: {
    gap: 10,
  },
  convCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: THEME.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    padding: 14,
    ...SHADOWS.subtle,
  },
  convAvatar: {
    width: 42,
    height: 42,
    borderRadius: RADII.md,
    backgroundColor: THEME.surfaceSub,
    alignItems: 'center',
    justifyContent: 'center',
  },
  convTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  convName: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '700',
    color: THEME.textTitle,
  },
  convDate: {
    fontSize: 11.5,
    color: THEME.textSubtle,
  },
  convArea: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.primary,
    marginTop: 2,
  },
  convPreview: {
    fontSize: 13,
    color: THEME.textMuted,
    marginTop: 3,
  },
});
