// src/screens/StudentProfileScreen.tsx
/**
 * Perfil del Estudiante Verificado — ATRIL v5.0.
 * Destino limpio de la barra inferior de 4 íconos (Profesores · Muro · Mensajes · Mi Perfil):
 * - Resumen de cuenta verificada y protección LOPNNA (si es menor de edad).
 * - Lista de profesores que sigue con acceso directo a su muro o dejar de seguir.
 * - Datos privados y acceso directo a Privacidad / Borrado de datos.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import THEME, { RADII, SHADOWS } from '../constants/theme';
import { PerfilUsuarioAtril } from '../services/authService';
import { obtenerCatalogoDocentes } from '../services/teacherCatalogService';
import { DocenteCatalogoItem } from '../types/atril.types';
import AppButton from '../components/AppButton';
import AppIcon from '../components/AppIcon';
import ChangePasswordCard from '../components/ChangePasswordCard';

export interface StudentProfileScreenProps {
  usuario: PerfilUsuarioAtril;
  followedTeacherIds: string[];
  onToggleFollow: (profesorId: string) => void | Promise<void>;
  onSelectTeacher: (docente: DocenteCatalogoItem) => void;
  onExploreWall: () => void;
  onOpenPrivacy: () => void;
  onGlobalSignOut?: () => Promise<void> | void;
}

export default function StudentProfileScreen({
  usuario,
  followedTeacherIds,
  onToggleFollow,
  onSelectTeacher,
  onExploreWall,
  onOpenPrivacy,
  onGlobalSignOut,
}: StudentProfileScreenProps) {
  const [catalogo, setCatalogo] = useState<DocenteCatalogoItem[]>([]);

  useEffect(() => {
    let activo = true;
    (async () => {
      try {
        const lista = await obtenerCatalogoDocentes({ limit: 80 });
        if (activo) setCatalogo(lista);
      } catch {
        // Silencioso si está offline
      }
    })();
    return () => {
      activo = false;
    };
  }, []);

  const profesoresSeguidos = useMemo(() => {
    const set = new Set(followedTeacherIds);
    return catalogo.filter((d) => set.has(d.profesor_id));
  }, [catalogo, followedTeacherIds]);

  return (
    <View style={styles.container}>
      {/* Cabecera del Estudiante */}
      <View style={styles.heroCard}>
        <View style={styles.verifiedBadge}>
          <AppIcon name="shield" size={13} color={THEME.gold} />
          <Text style={styles.verifiedText}>Estudiante verificado · Fundaoboe</Text>
        </View>
        <Text style={styles.name}>{usuario.nombre_completo}</Text>
        <Text style={styles.subText}>
          {usuario.es_menor
            ? 'Cuenta menor de edad tutelada (LOPNNA)'
            : 'Estudiante acreditado · Fundaoboe'}
        </Text>
      </View>

      {/* Profesores que sigue */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <AppIcon name="heartFilled" size={16} color={THEME.primary} />
          <Text style={styles.cardTitle}>
            Profesores que sigues ({followedTeacherIds.length})
          </Text>
        </View>

        {profesoresSeguidos.length === 0 ? (
          <View style={styles.emptyFollows}>
            <Text style={styles.emptyFollowsText}>
              Aún no sigues profesores. Explora el Muro de Artistas para seguir a tus maestros
              favoritos y tener sus muestras siempre a mano.
            </Text>
            <AppButton
              label="Explorar Muro de Artistas"
              variant="secondary"
              icon="compass"
              compact
              onPress={onExploreWall}
            />
          </View>
        ) : (
          <View style={styles.followList}>
            {profesoresSeguidos.map((doc) => (
              <View key={doc.id} style={styles.followRow}>
                <TouchableOpacity
                  style={{ flex: 1 }}
                  onPress={() => onSelectTeacher(doc)}
                  accessibilityRole="button"
                  accessibilityLabel={`Abrir muro de ${doc.nombre}`}
                >
                  <Text style={styles.followName}>{doc.nombre}</Text>
                  <Text style={styles.followArea}>{doc.areaPrincipal}</Text>
                </TouchableOpacity>
                <AppButton
                  label="Ver muro"
                  variant="secondary"
                  compact
                  onPress={() => onSelectTeacher(doc)}
                />
                <TouchableOpacity
                  style={styles.unfollowIconBtn}
                  onPress={() => onToggleFollow(doc.profesor_id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Dejar de seguir a ${doc.nombre}`}
                >
                  <AppIcon name="close" size={15} color={THEME.textMuted} />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}
      </View>

      {/* Datos privados de la cuenta */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <AppIcon name="lock" size={16} color={THEME.primary} />
          <Text style={styles.cardTitle}>Datos privados de tu cuenta</Text>
        </View>

        <View style={styles.infoList}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Correo electrónico</Text>
            <Text style={styles.infoValue} selectable>
              {usuario.email}
            </Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Cédula o documento</Text>
            <Text style={styles.infoValue} selectable>
              {usuario.cedula_identidad || 'No especificada'}
            </Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Teléfono de contacto</Text>
            <Text style={styles.infoValue} selectable>
              {usuario.telefono || 'No especificado'}
            </Text>
          </View>

          {usuario.es_menor && (
            <>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Representante legal (LOPNNA)</Text>
                <Text style={styles.infoValue}>
                  {usuario.nombre_representante || 'Registrado'}
                </Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Cédula del representante</Text>
                <Text style={styles.infoValue}>
                  {usuario.cedula_representante || 'Registrada'}
                </Text>
              </View>
            </>
          )}
        </View>

        <Text style={styles.privacyHint}>
          Tu correo, teléfono y cédula jamás se muestran en público. Toda coordinación con los
          profesores ocurre en el chat interno de ATRIL.
        </Text>

        <AppButton
          label="Eliminar cuenta y privacidad"
          variant="secondary"
          icon="shield"
          fullWidth
          onPress={onOpenPrivacy}
          style={{ marginTop: 12 }}
        />
      </View>

      <ChangePasswordCard onGlobalSignOut={onGlobalSignOut} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 14,
    paddingBottom: 16,
  },
  heroCard: {
    backgroundColor: THEME.navy,
    borderRadius: RADII.lg,
    padding: 18,
    ...SHADOWS.card,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: THEME.navySurface,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.sm,
    marginBottom: 10,
  },
  verifiedText: {
    color: THEME.gold,
    fontSize: 11.5,
    fontWeight: '600',
  },
  name: {
    color: THEME.surface,
    fontSize: 20,
    fontWeight: '700',
  },
  subText: {
    color: THEME.surfaceSub,
    fontSize: 13,
    marginTop: 4,
    lineHeight: 19,
  },
  card: {
    backgroundColor: THEME.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    padding: 16,
    ...SHADOWS.card,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  cardTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    color: THEME.textTitle,
  },
  emptyFollows: {
    backgroundColor: THEME.background,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: THEME.borderSoft,
    padding: 14,
    gap: 10,
    alignItems: 'flex-start',
  },
  emptyFollowsText: {
    fontSize: 13,
    color: THEME.textMuted,
    lineHeight: 19,
  },
  followList: {
    gap: 8,
  },
  followRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: THEME.background,
    borderWidth: 1,
    borderColor: THEME.borderSoft,
    borderRadius: RADII.md,
    padding: 10,
  },
  followName: {
    fontSize: 14,
    fontWeight: '700',
    color: THEME.textTitle,
  },
  followArea: {
    fontSize: 12,
    color: THEME.primary,
    fontWeight: '500',
    marginTop: 2,
  },
  unfollowIconBtn: {
    width: 34,
    height: 34,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoList: {
    gap: 10,
  },
  infoRow: {
    borderBottomWidth: 1,
    borderBottomColor: THEME.borderSoft,
    paddingBottom: 8,
  },
  infoLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.textMuted,
    marginBottom: 2,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '500',
    color: THEME.textBody,
  },
  privacyHint: {
    fontSize: 12,
    color: THEME.textMuted,
    marginTop: 10,
    lineHeight: 18,
  },
});
