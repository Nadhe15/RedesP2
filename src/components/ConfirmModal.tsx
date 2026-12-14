// src/components/ConfirmModal.tsx
/**
 * Modal de confirmación claro sin doble negación ni botones "Sí/No" ambiguos (UX-03 — Video v30).
 */
import React from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import THEME, { RADII, SHADOWS } from '../constants/theme';
import { useEscapeKey } from '../hooks/useEscapeKey';
import AppButton from './AppButton';
import AppIcon from './AppIcon';

export interface ConfirmModalProps {
  visible: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export default function ConfirmModal({
  visible,
  title,
  description,
  confirmLabel,
  cancelLabel,
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  useEscapeKey(visible && !loading, onCancel);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <View style={styles.backdrop}>
        <View style={styles.dialog} accessibilityViewIsModal>
          <View style={styles.headerRow}>
            <View style={[styles.iconWrap, destructive && styles.iconWrapDanger]}>
              <AppIcon
                name={destructive ? 'alert' : 'info'}
                size={20}
                color={destructive ? THEME.danger : THEME.primary}
              />
            </View>
            <Text style={styles.title}>{title}</Text>
          </View>

          <Text style={styles.description}>{description}</Text>

          <View style={styles.actionsRow}>
            <AppButton
              label={cancelLabel}
              variant="secondary"
              compact
              onPress={onCancel}
              disabled={loading}
              style={styles.actionFlex}
            />
            <AppButton
              label={confirmLabel}
              variant={destructive ? 'destructiveSolid' : 'primary'}
              compact
              loading={loading}
              loadingLabel="Procesando..."
              onPress={onConfirm}
              style={styles.actionFlex}
            />
          </View>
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
  dialog: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: THEME.surface,
    borderRadius: RADII.lg,
    padding: 20,
    borderWidth: 1,
    borderColor: THEME.borderSoft,
    ...SHADOWS.card,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: RADII.sm,
    backgroundColor: THEME.surfaceSub,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapDanger: {
    backgroundColor: THEME.dangerTint,
  },
  title: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: THEME.textTitle,
  },
  description: {
    fontSize: 13.5,
    color: THEME.textBody,
    lineHeight: 20,
    marginBottom: 18,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  actionFlex: {
    flex: 1,
  },
});
