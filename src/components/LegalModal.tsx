// src/components/LegalModal.tsx
/**
 * Modal de Términos de Uso, Política de Privacidad, LOPNNA y Eliminación de Datos (CLN-02 — Videos v08 y v26).
 */
import React from 'react';
import { Linking, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import THEME, { RADII, SHADOWS } from '../constants/theme';
import { AVISO_LEGAL_LOPNNA_MENORES } from '../constants/lopnna';
import { useEscapeKey } from '../hooks/useEscapeKey';
import AppButton from './AppButton';

export type LegalTab = 'privacidad' | 'terminos' | 'borrado';

export interface LegalModalProps {
  visible: boolean;
  initialSection?: LegalTab;
  onClose: () => void;
}

export default function LegalModal({
  visible,
  initialSection = 'privacidad',
  onClose,
}: LegalModalProps) {
  useEscapeKey(visible, onClose);

  const titulo =
    initialSection === 'terminos'
      ? 'Términos de Uso — ATRIL (Fundaoboe)'
      : initialSection === 'borrado'
      ? 'Eliminación de Cuenta y Datos Personales'
      : 'Política de Privacidad y Protección de Menores';

  const abrirCorreoBorrado = () => {
    const mailto =
      'mailto:acreditacion@fundaoboe.org.ve?subject=Solicitud%20de%20eliminaci%C3%B3n%20de%20datos%20ATRIL';
    Linking.openURL(mailto).catch(() => {});
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card} accessibilityViewIsModal>
          <Text style={styles.title}>{titulo}</Text>

          <ScrollView style={styles.scroll} showsVerticalScrollIndicator>
            {initialSection === 'privacidad' && (
              <View style={styles.section}>
                <Text style={styles.heading}>1. Datos mínimos recopilados</Text>
                <Text style={styles.body}>
                  ATRIL recopila únicamente los datos necesarios para la acreditación institucional
                  ante Fundaoboe (Caracas, Venezuela): nombre, correo, documento de identidad,
                  teléfono y, para menores de 18 años, datos del representante legal.
                </Text>

                <Text style={styles.heading}>2. Privacidad y aislamiento (RLS)</Text>
                <Text style={styles.body}>
                  Tu correo, cédula y teléfono nunca son visibles en el directorio público ni en el
                  perfil de profesores. Las conversaciones internas están protegidas por políticas
                  Row Level Security (RLS) en PostgreSQL.
                </Text>

                <Text style={styles.heading}>3. Protección de menores (LOPNNA)</Text>
                <Text style={styles.body}>{AVISO_LEGAL_LOPNNA_MENORES}</Text>
                <Text style={styles.body}>
                  Los menores nunca tienen perfil público y sus nombres completos se enmascaran en
                  cualquier valoración pública.
                </Text>

                <Text style={styles.heading}>4. Almacenamiento técnico y sin rastreadores</Text>
                <Text style={styles.body}>
                  ATRIL no utiliza cookies publicitarias ni rastreadores de terceros; emplea
                  únicamente almacenamiento técnico estrictamente necesario para mantener tu sesión
                  autenticada ante Fundaoboe (Caracas, Venezuela).
                </Text>
              </View>
            )}

            {initialSection === 'terminos' && (
              <View style={styles.section}>
                <Text style={styles.heading}>1. Alcance institucional</Text>
                <Text style={styles.body}>
                  ATRIL es una plataforma institucional de formación musical operada por Fundaoboe
                  (Fundación Venezolana del Oboe, Caracas, Venezuela). No procesa pagos ni
                  billeteras digitales dentro de la aplicación.
                </Text>

                <Text style={styles.heading}>2. Verificación institucional obligatoria</Text>
                <Text style={styles.body}>
                  Todos los usuarios pasan por verificación mediante acreditacion@fundaoboe.org.ve.
                  El filtro de docentes incluye revisión de trayectoria y entrevista institucional.
                  Fundaoboe puede suspender cuentas que incumplan las normas académicas o de
                  resguardo infantil.
                </Text>

                <Text style={styles.heading}>3. Reseñas y uso responsable</Text>
                <Text style={styles.body}>
                  Solo estudiantes verificados pueden publicar valoraciones verídicas sobre sus
                  clases. El responsable de soporte institucional es acreditacion@fundaoboe.org.ve.
                </Text>
              </View>
            )}

            {initialSection === 'borrado' && (
              <View style={styles.section}>
                <Text style={styles.heading}>Eliminar cuenta</Text>
                <Text style={styles.body}>
                  Para eliminar tu cuenta, escríbenos desde tu correo registrado a{' '}
                  <Text style={styles.inlineEmail} selectable>
                    acreditacion@fundaoboe.org.ve
                  </Text>
                  . Tu cuenta se eliminará en un par de días.
                </Text>
                <AppButton
                  label="Solicitar eliminación"
                  variant="secondary"
                  icon="mail"
                  onPress={abrirCorreoBorrado}
                  style={{ marginTop: 6 }}
                />
              </View>
            )}
          </ScrollView>

          <AppButton label="Entendido" variant="primary" fullWidth onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 25, 47, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '82%',
    backgroundColor: THEME.surface,
    borderRadius: RADII.lg,
    padding: 20,
    borderWidth: 1,
    borderColor: THEME.borderSoft,
    ...SHADOWS.card,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: THEME.textTitle,
    marginBottom: 12,
  },
  scroll: {
    marginBottom: 16,
  },
  section: {
    gap: 8,
  },
  heading: {
    fontSize: 14,
    fontWeight: '700',
    color: THEME.primary,
    marginTop: 6,
  },
  body: {
    fontSize: 13.5,
    color: THEME.textBody,
    lineHeight: 20,
  },
  inlineEmail: {
    fontWeight: '700',
    color: THEME.navy,
  },
});
