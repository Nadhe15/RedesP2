// src/components/ChangePasswordCard.tsx
/**
 * Tarjeta plegable de Cambio de Contraseña en Mi Perfil (Estudiante y Profesor) — ATRIL v5.0.
 * - Mantiene Mi Perfil limpio (se expande solo cuando el usuario decide cambiar su clave).
 * - Valida mínimo 8 caracteres, coincidencia exacta y feedback en 3 estados.
 */
import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import THEME, { LAYOUT, RADII, SHADOWS } from '../constants/theme';
import { cambiarContrasenaActual } from '../services/authService';
import { validarFortalezaContrasena } from '../lib/validation';
import AppButton from './AppButton';
import AppIcon from './AppIcon';
import ConfirmModal from './ConfirmModal';
import FormInput from './FormInput';

export interface ChangePasswordCardProps {
  onGlobalSignOut?: () => Promise<void> | void;
}

export default function ChangePasswordCard({
  onGlobalSignOut,
}: ChangePasswordCardProps) {
  const [abierto, setAbierto] = useState(false);
  const [nuevaClave, setNuevaClave] = useState('');
  const [confirmarClave, setConfirmarClave] = useState('');
  const [mostrarClaves, setMostrarClaves] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [actualizadaOk, setActualizadaOk] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmGlobalOpen, setConfirmGlobalOpen] = useState(false);
  const [cerrandoGlobal, setCerrandoGlobal] = useState(false);

  const handleGuardar = async () => {
    if (guardando) return;
    setErrorMsg(null);
    setActualizadaOk(false);

    const checkPwd = validarFortalezaContrasena(nuevaClave);
    if (!checkPwd.esValida) {
      setErrorMsg(checkPwd.error || 'Elige una contraseña más segura.');
      return;
    }
    if (nuevaClave !== confirmarClave) {
      setErrorMsg('Las contraseñas no coinciden.');
      return;
    }

    setGuardando(true);
    try {
      await cambiarContrasenaActual(nuevaClave, confirmarClave);
      setNuevaClave('');
      setConfirmarClave('');
      setActualizadaOk(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo cambiar la contraseña.'
      );
    } finally {
      setGuardando(false);
    }
  };

  return (
    <View style={styles.card}>
      <TouchableOpacity
        style={styles.headerRow}
        onPress={() => {
          setAbierto((v) => !v);
          setErrorMsg(null);
          setActualizadaOk(false);
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded: abierto }}
      >
        <View style={styles.headerLeft}>
          <AppIcon name="lock" size={16} color={THEME.primary} />
          <View>
            <Text style={styles.title}>Seguridad y contraseña</Text>
            <Text style={styles.subtitle}>
              {abierto
                ? 'Define una nueva contraseña de acceso'
                : 'Cambia tu contraseña cuando lo necesites'}
            </Text>
          </View>
        </View>
        <Text style={styles.toggleLabel}>{abierto ? 'Cerrar' : 'Cambiar'}</Text>
      </TouchableOpacity>

      {abierto && (
        <View style={styles.form}>
          <FormInput
            label="Nueva contraseña"
            placeholder="Ej. Oboe2026!"
            helperText="Mínimo 8 caracteres combinando letras y números (evita claves comunes)."
            value={nuevaClave}
            onChangeText={(t) => {
              setNuevaClave(t);
              setErrorMsg(null);
              setActualizadaOk(false);
            }}
            secureTextEntry={!mostrarClaves}
            autoComplete="new-password"
            rightActionLabel={mostrarClaves ? 'Ocultar' : 'Ver'}
            onRightActionPress={() => setMostrarClaves((v) => !v)}
          />

          <FormInput
            label="Confirmar nueva contraseña"
            placeholder="Repite tu nueva contraseña"
            value={confirmarClave}
            onChangeText={(t) => {
              setConfirmarClave(t);
              setErrorMsg(null);
              setActualizadaOk(false);
            }}
            secureTextEntry={!mostrarClaves}
            autoComplete="new-password"
          />

          {errorMsg ? (
            <View style={styles.errorBanner} accessibilityRole="alert">
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : null}

          {actualizadaOk ? (
            <View style={styles.successBanner} accessibilityRole="alert">
              <Text style={styles.successText}>
                Tu contraseña se actualizó correctamente.
              </Text>
            </View>
          ) : null}

          <AppButton
            label="Guardar nueva contraseña"
            variant="primary"
            icon="check"
            fullWidth
            loading={guardando}
            loadingLabel="Actualizando..."
            done={actualizadaOk}
            doneLabel="Contraseña actualizada"
            onPress={handleGuardar}
          />
        </View>
      )}

      {onGlobalSignOut ? (
        <View style={styles.globalSignOutBox}>
          <Text style={styles.globalHint}>
            ¿Sospechas de un acceso en otro teléfono o computadora? Revoca todas las sesiones
            activas al instante.
          </Text>
          <AppButton
            label="Cerrar sesión en todos los dispositivos"
            variant="destructive"
            icon="logout"
            fullWidth
            loading={cerrandoGlobal}
            loadingLabel="Cerrando sesiones..."
            onPress={() => setConfirmGlobalOpen(true)}
          />
        </View>
      ) : null}

      <ConfirmModal
        visible={confirmGlobalOpen}
        title="¿Cerrar sesión en todos los dispositivos?"
        description="Se cerrará tu sesión en este y en cualquier otro teléfono o navegador donde hayas ingresado. Tendrás que volver a iniciar sesión."
        confirmLabel="Cerrar todas las sesiones"
        cancelLabel="Cancelar"
        destructive
        loading={cerrandoGlobal}
        onCancel={() => setConfirmGlobalOpen(false)}
        onConfirm={async () => {
          if (!onGlobalSignOut || cerrandoGlobal) return;
          setCerrandoGlobal(true);
          try {
            await onGlobalSignOut();
          } finally {
            setCerrandoGlobal(false);
            setConfirmGlobalOpen(false);
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: THEME.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    padding: 16,
    ...SHADOWS.card,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    minHeight: LAYOUT.minTapTarget,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: THEME.textTitle,
  },
  subtitle: {
    fontSize: 12.5,
    color: THEME.textMuted,
    marginTop: 2,
  },
  toggleLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: THEME.primary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: THEME.surfaceSub,
    borderRadius: RADII.sm,
  },
  form: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: THEME.borderSoft,
  },
  errorBanner: {
    backgroundColor: THEME.dangerTint,
    borderRadius: RADII.sm,
    padding: 10,
    marginBottom: 12,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.dangerText,
  },
  successBanner: {
    backgroundColor: THEME.successTint,
    borderRadius: RADII.sm,
    padding: 10,
    marginBottom: 12,
  },
  successText: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.successText,
  },
  globalSignOutBox: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: THEME.borderSoft,
    gap: 10,
  },
  globalHint: {
    fontSize: 12.5,
    color: THEME.textMuted,
    lineHeight: 18,
  },
});
