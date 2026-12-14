// src/components/FormInput.tsx
/**
 * Campo de formulario estandarizado — ATRIL v5.0 (UX-05 — Videos v12 y v25).
 * Regla: "Label arriba y fijo, ejemplo de formato adentro, ayuda abajo, foco visible y validación al salir (onBlur)."
 */
import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TouchableOpacity,
  View,
} from 'react-native';
import THEME, { LAYOUT, RADII } from '../constants/theme';

export interface FormInputProps extends Omit<TextInputProps, 'style'> {
  label: string;
  helperText?: string;
  errorText?: string;
  rightActionLabel?: string;
  onRightActionPress?: () => void;
  inputRef?: React.Ref<React.ComponentRef<typeof TextInput>>;
}

export default function FormInput({
  label,
  helperText,
  errorText,
  rightActionLabel,
  onRightActionPress,
  inputRef,
  onFocus,
  onBlur,
  ...rest
}: FormInputProps) {
  const [focused, setFocused] = useState(false);
  const hasError = Boolean(errorText);

  return (
    <View style={styles.wrapper}>
      <Text
        style={[
          styles.label,
          focused && !hasError && styles.labelFocused,
          hasError && styles.labelError,
        ]}
      >
        {label}
      </Text>

      <View
        style={[
          styles.inputBox,
          focused && !hasError && styles.inputBoxFocused,
          hasError && styles.inputBoxError,
        ]}
      >
        <TextInput
          ref={inputRef}
          style={[styles.input, rest.multiline && styles.inputMultiline]}
          placeholderTextColor={THEME.textSubtle}
          accessibilityLabel={rest.accessibilityLabel || label}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...rest}
        />

        {rightActionLabel && onRightActionPress ? (
          <TouchableOpacity
            style={styles.rightBtn}
            onPress={onRightActionPress}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel={rightActionLabel}
          >
            <Text style={styles.rightBtnText}>{rightActionLabel}</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {hasError ? (
        <Text style={styles.errorText} accessibilityRole="alert">
          {errorText}
        </Text>
      ) : helperText ? (
        <Text style={styles.helperText}>{helperText}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: 14,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.textTitle,
    marginBottom: 6,
  },
  labelFocused: {
    color: THEME.primary,
  },
  labelError: {
    color: THEME.danger,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.surface,
    borderWidth: 1.25,
    borderColor: THEME.borderUi,
    borderRadius: RADII.md,
    minHeight: LAYOUT.minTapTarget,
    paddingHorizontal: 12,
  },
  inputBoxFocused: {
    borderColor: THEME.borderFocus,
    borderWidth: 1.75,
    backgroundColor: THEME.surface,
  },
  inputBoxError: {
    borderColor: THEME.danger,
    backgroundColor: '#FFF7F7',
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: THEME.textBody,
    paddingVertical: 10,
  },
  inputMultiline: {
    minHeight: 84,
    textAlignVertical: 'top',
  },
  rightBtn: {
    paddingLeft: 10,
    paddingVertical: 6,
    minHeight: 36,
    justifyContent: 'center',
  },
  rightBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: THEME.primary,
  },
  helperText: {
    fontSize: 12,
    color: THEME.textMuted,
    marginTop: 5,
    lineHeight: 17,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.danger,
    marginTop: 5,
    lineHeight: 17,
  },
});
