// src/screens/PendingVerificationScreen.tsx
/**
 * Sala de Espera / Cuenta Suspendida — ATRIL v5.0 (ROB-02, UX-01, UX-03, UX-04, UX-07, CLN-02).
 * - Contenedor centrado responsivo (`maxWidth: 640`).
 * - Correo `acreditacion@fundaoboe.org.ve` seleccionable + botón "Copiar correo" (feedback ✓ Copiado) + "Abrir correo" (`mailto:`).
 * - Manejo explícito de errores de red y botón `Salir` consistente + acceso a eliminación de datos.
 */
import React, { useState } from 'react';
import {
  Linking,
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import THEME, { LAYOUT, RADII, SHADOWS } from '../constants/theme';
import {
  consultarEstadoVerificacionActual,
  PerfilUsuarioAtril,
} from '../services/authService';
import AppButton from '../components/AppButton';
import AppIcon from '../components/AppIcon';
import LegalModal from '../components/LegalModal';

export interface PendingVerificationScreenProps {
  usuario: PerfilUsuarioAtril;
  onStatusUpdated?: (usuarioActualizado: PerfilUsuarioAtril) => void;
  onRefreshStatus?: () => Promise<void> | void;
  onLogout: () => void;
}

const CORREO_ACREDITACION_FUNDAOBOE = 'acreditacion@fundaoboe.org.ve';

export default function PendingVerificationScreen({
  usuario,
  onStatusUpdated,
  onRefreshStatus,
  onLogout,
}: PendingVerificationScreenProps) {
  const [verificando, setVerificando] = useState<boolean>(false);
  const [mensajeEstado, setMensajeEstado] = useState<string | null>(null);
  const [esErrorEstado, setEsErrorEstado] = useState<boolean>(false);
  const [copiado, setCopiado] = useState<boolean>(false);
  const [mostrarBorrado, setMostrarBorrado] = useState<boolean>(false);

  const esSuspendido = usuario.estado_verificacion === 'suspendido';
  const esDocente = usuario.rol_v5 === 'docente' || usuario.rol === 'docente';

  const handleCopiarCorreo = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(CORREO_ACREDITACION_FUNDAOBOE);
      }
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setCopiado(false);
    }
  };

  const handleAbrirCorreo = () => {
    const subject = encodeURIComponent(
      `Acreditación ATRIL — ${usuario.nombre_completo}`
    );
    Linking.openURL(`mailto:${CORREO_ACREDITACION_FUNDAOBOE}?subject=${subject}`).catch(
      () => {}
    );
  };

  const handleRefrescarEstado = async () => {
    if (verificando) return;
    setVerificando(true);
    setMensajeEstado(null);
    setEsErrorEstado(false);
    try {
      if (onRefreshStatus) {
        await onRefreshStatus();
      }
      const actualizado = await consultarEstadoVerificacionActual(usuario);
      onStatusUpdated?.(actualizado);

      if (actualizado.estado_verificacion === 'verificado') {
        setMensajeEstado('Tu cuenta fue verificada por Fundaoboe.');
      } else if (actualizado.estado_verificacion === 'suspendido') {
        setMensajeEstado(
          'Tu cuenta figura como suspendida. Comunícate con el comité académico.'
        );
      } else {
        setMensajeEstado(
          'Tu solicitud sigue en estado «Pendiente de verificación» por Fundaoboe.'
        );
      }
    } catch (err) {
      setEsErrorEstado(true);
      setMensajeEstado(
        err instanceof Error
          ? err.message
          : 'No se pudo comprobar tu estado en Supabase. Intenta nuevamente.'
      );
    } finally {
      setVerificando(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.centered}>
          <View style={[styles.statusHeader, esSuspendido && styles.statusHeaderDanger]}>
            <View style={styles.badgePill}>
              <AppIcon
                name={esSuspendido ? 'alert' : 'shield'}
                size={15}
                color={esSuspendido ? THEME.danger : THEME.gold}
              />
              <Text
                style={[styles.badgeText, esSuspendido && { color: THEME.dangerTint }]}
              >
                {esSuspendido ? 'Cuenta suspendida' : 'Pendiente de verificación'}
              </Text>
            </View>

            <Text style={styles.title}>
              {esSuspendido
                ? 'Acceso restringido temporalmente'
                : 'Completa tu verificación institucional'}
            </Text>
            <Text style={styles.subtitle}>
              {esSuspendido
                ? 'Tu cuenta fue suspendida por el comité de Fundaoboe. Escribe al correo oficial para aclarar tu situación.'
                : esDocente
                ? 'Para garantizar la calidad académica y seguridad institucional, los docentes pasan por revisión documental y entrevista con Fundaoboe.'
                : 'Por seguridad de toda la comunidad (y resguardo LOPNNA), todas las cuentas pasan por verificación de Fundaoboe antes de acceder al chat y perfiles completos.'}
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Correo oficial de acreditación</Text>
            <Text style={styles.emailHighlight} selectable>
              {CORREO_ACREDITACION_FUNDAOBOE}
            </Text>
            <Text style={styles.instructions}>
              {esDocente
                ? 'Envía tu síntesis curricular, constancia de trayectoria musical y copia de tu documento de identidad para coordinar tu entrevista online.'
                : usuario.es_menor
                ? 'Tu representante legal debe enviar una copia de su documento de identidad y confirmación de autorización LOPNNA indicando el correo registrado.'
                : 'Envía una copia de tu documento de identidad indicando el correo electrónico con el que te registraste en ATRIL.'}
            </Text>

            <View style={styles.emailActions}>
              <AppButton
                label={copiado ? 'Correo copiado' : 'Copiar correo'}
                variant="secondary"
                icon="copy"
                done={copiado}
                compact
                onPress={handleCopiarCorreo}
                style={{ flex: 1 }}
              />
              <AppButton
                label="Abrir correo"
                variant="secondary"
                icon="mail"
                compact
                onPress={handleAbrirCorreo}
                style={{ flex: 1 }}
              />
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Resumen de tu solicitud</Text>
            <View style={styles.dataList}>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>Titular</Text>
                <Text style={styles.dataValue} selectable>
                  {usuario.nombre_completo}
                </Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>Correo</Text>
                <Text style={styles.dataValue} selectable>
                  {usuario.email}
                </Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>Perfil</Text>
                <Text style={styles.dataValue}>
                  {esDocente
                    ? `Docente (${usuario.area_docente || 'Oboe Sinfónico'})`
                    : usuario.es_menor
                    ? 'Estudiante menor de edad (con representante legal)'
                    : 'Estudiante adulto'}
                </Text>
              </View>
              {usuario.es_menor && usuario.nombre_representante ? (
                <View style={styles.dataItem}>
                  <Text style={styles.dataLabel}>Representante legal (LOPNNA)</Text>
                  <Text style={styles.dataValue} selectable>
                    {usuario.nombre_representante} ({usuario.cedula_representante || 'Sin cédula'})
                  </Text>
                </View>
              ) : null}
            </View>
          </View>

          {mensajeEstado ? (
            <View
              style={[styles.feedbackBox, esErrorEstado && styles.feedbackBoxError]}
              accessibilityRole="alert"
            >
              <Text
                style={[styles.feedbackText, esErrorEstado && styles.feedbackTextError]}
              >
                {mensajeEstado}
              </Text>
            </View>
          ) : null}

          <View style={styles.footerActions}>
            <AppButton
              label="Comprobar estado de verificación"
              variant="primary"
              icon="refresh"
              fullWidth
              loading={verificando}
              loadingLabel="Consultando en Supabase..."
              onPress={handleRefrescarEstado}
            />

            <AppButton
              label="Cerrar sesión"
              variant="ghost"
              icon="logout"
              fullWidth
              onPress={onLogout}
            />

            <TouchableOpacity
              style={styles.deleteLink}
              onPress={() => setMostrarBorrado(true)}
              accessibilityRole="button"
            >
              <Text style={styles.deleteLinkText}>
                Solicitar eliminación de mi cuenta y datos
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      <LegalModal
        visible={mostrarBorrado}
        initialSection="borrado"
        onClose={() => setMostrarBorrado(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: THEME.background,
    paddingTop: Platform.OS === 'android' ? RNStatusBar.currentHeight : 0,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 32,
  },
  centered: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    gap: 14,
  },
  statusHeader: {
    backgroundColor: THEME.navy,
    borderRadius: RADII.lg,
    padding: 20,
    ...SHADOWS.card,
  },
  statusHeaderDanger: {
    backgroundColor: '#450A0A',
  },
  badgePill: {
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
  badgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.gold,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: THEME.surface,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 13.5,
    color: THEME.surfaceSub,
    lineHeight: 20,
  },
  card: {
    backgroundColor: THEME.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    padding: 16,
    ...SHADOWS.subtle,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: THEME.textTitle,
    marginBottom: 8,
  },
  emailHighlight: {
    fontSize: 15,
    fontWeight: '700',
    color: THEME.primary,
    backgroundColor: THEME.surfaceSub,
    padding: 12,
    borderRadius: RADII.sm,
    marginBottom: 10,
  },
  instructions: {
    fontSize: 13.5,
    color: THEME.textBody,
    lineHeight: 20,
    marginBottom: 12,
  },
  emailActions: {
    flexDirection: 'row',
    gap: 10,
  },
  dataList: {
    gap: 10,
  },
  dataItem: {
    borderBottomWidth: 1,
    borderBottomColor: THEME.borderSoft,
    paddingBottom: 8,
  },
  dataLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.textMuted,
    marginBottom: 2,
  },
  dataValue: {
    fontSize: 14,
    color: THEME.textBody,
    fontWeight: '500',
  },
  feedbackBox: {
    backgroundColor: THEME.surfaceSub,
    borderRadius: RADII.md,
    padding: 12,
    borderWidth: 1,
    borderColor: THEME.primary,
  },
  feedbackBoxError: {
    backgroundColor: THEME.dangerTint,
    borderColor: THEME.danger,
  },
  feedbackText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: THEME.primary,
  },
  feedbackTextError: {
    color: THEME.dangerText,
  },
  footerActions: {
    gap: 8,
  },
  deleteLink: {
    minHeight: LAYOUT.minTapTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteLinkText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: THEME.textMuted,
    textDecorationLine: 'underline',
  },
});
