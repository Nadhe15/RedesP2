// src/components/AppButton.tsx
/**
 * Botón unificado ATRIL v5.0 (UX-03 & UX-04 — Videos v15, v16, v22, v28, v30).
 * - 4 variantes claras: `primary` (relleno), `secondary` (outline), `ghost` (texto),
 *   `destructive` (outline rojo o sólido rojo en confirmación final) y `success` (aprobación).
 * - Feedback de 3 estados (listo -> procesando con spinner -> confirmado) + protección anti doble clic.
 * - Área táctil garantizada >= 44px y accesibilidad WCAG AA.
 */
import React, { useRef } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import THEME, { LAYOUT, RADII } from '../constants/theme';
import AppIcon, { IconName } from './AppIcon';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'destructive'
  | 'destructiveSolid'
  | 'success';

export interface AppButtonProps {
  label: string;
  onPress: () => void | Promise<void>;
  variant?: ButtonVariant;
  icon?: IconName;
  loading?: boolean;
  loadingLabel?: string;
  done?: boolean;
  doneLabel?: string;
  disabled?: boolean;
  fullWidth?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export default function AppButton({
  label,
  onPress,
  variant = 'primary',
  icon,
  loading = false,
  loadingLabel,
  done = false,
  doneLabel,
  disabled = false,
  fullWidth = false,
  compact = false,
  style,
  accessibilityLabel,
}: AppButtonProps) {
  const lockRef = useRef(false);
  const isDisabled = disabled || loading;

  const handlePress = () => {
    if (isDisabled || lockRef.current) return;
    lockRef.current = true;
    Promise.resolve(onPress()).finally(() => {
      lockRef.current = false;
    });
  };

  const fgColor =
    variant === 'primary' || variant === 'destructiveSolid' || variant === 'success'
      ? THEME.surface
      : variant === 'destructive'
      ? THEME.danger
      : THEME.primary;

  const textShown = loading
    ? loadingLabel || 'Procesando...'
    : done
    ? doneLabel || label
    : label;

  return (
    <Pressable
      onPress={handlePress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || textShown}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
        fullWidth && styles.fullWidth,
        variant === 'primary' && styles.primary,
        variant === 'secondary' && styles.secondary,
        variant === 'ghost' && styles.ghost,
        variant === 'destructive' && styles.destructive,
        variant === 'destructiveSolid' && styles.destructiveSolid,
        variant === 'success' && styles.success,
        pressed && !isDisabled && styles.pressed,
        isDisabled && styles.disabled,
        style,
      ]}
    >
      <View style={styles.contentRow}>
        {loading ? (
          <ActivityIndicator size="small" color={fgColor} />
        ) : done ? (
          <AppIcon name="check" size={16} color={fgColor} />
        ) : icon ? (
          <AppIcon name={icon} size={16} color={fgColor} />
        ) : null}
        <Text
          style={[
            styles.label,
            compact && styles.labelCompact,
            { color: fgColor },
          ]}
          numberOfLines={1}
        >
          {textShown}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: LAYOUT.minTapTarget,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compact: {
    minHeight: LAYOUT.minTapTarget,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.sm,
  },
  fullWidth: {
    width: '100%',
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primary: {
    backgroundColor: THEME.primary,
  },
  secondary: {
    backgroundColor: THEME.surface,
    borderWidth: 1.5,
    borderColor: THEME.primary,
  },
  ghost: {
    backgroundColor: 'transparent',
  },
  destructive: {
    backgroundColor: THEME.surface,
    borderWidth: 1.5,
    borderColor: THEME.danger,
  },
  destructiveSolid: {
    backgroundColor: THEME.danger,
  },
  success: {
    backgroundColor: THEME.success,
  },
  pressed: {
    opacity: 0.84,
    transform: [{ scale: 0.99 }],
  },
  disabled: {
    opacity: 0.5,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  labelCompact: {
    fontSize: 13,
  },
});
