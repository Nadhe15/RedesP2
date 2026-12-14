// src/components/PhoneCountryInput.tsx
/**
 * Selector de Código de País + Campo Telefónico Normalizado — ATRIL v5.0.
 * - Previene errores de espacios, guiones o cero inicial (ej. 0412 555-0192 -> +584125550192).
 * - Venezuela (+58) por defecto, con modal buscable de Latinoamérica, Norteamérica y Europa.
 */
import React, { useMemo, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import THEME, { LAYOUT, RADII, SHADOWS } from '../constants/theme';
import {
  CountryDialCode,
  DEFAULT_COUNTRY_ISO,
  filtrarPaisesPorBusqueda,
  formatearTelefonoInternacional,
  limpiarNumeroLocal,
  obtenerPaisPorIso,
} from '../constants/countryCodes';
import { useEscapeKey } from '../hooks/useEscapeKey';
import AppIcon from './AppIcon';

export interface PhoneCountryInputProps {
  label?: string;
  countryIso?: string;
  localNumber: string;
  onChangeCountry: (country: CountryDialCode) => void;
  onChangeLocalNumber: (localRaw: string, e164Formatted: string) => void;
  onBlur?: () => void;
  errorText?: string;
}

export default function PhoneCountryInput({
  label = 'Teléfono de contacto',
  countryIso = DEFAULT_COUNTRY_ISO,
  localNumber,
  onChangeCountry,
  onChangeLocalNumber,
  onBlur,
  errorText,
}: PhoneCountryInputProps) {
  const [modalVisible, setModalVisible] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [focused, setFocused] = useState(false);

  useEscapeKey(modalVisible, () => {
    setModalVisible(false);
    setBusqueda('');
  });

  const paisActivo = useMemo(() => obtenerPaisPorIso(countryIso), [countryIso]);
  const paisesFiltrados = useMemo(
    () => filtrarPaisesPorBusqueda(busqueda),
    [busqueda]
  );

  const e164Preview = useMemo(
    () => formatearTelefonoInternacional(paisActivo.dialCode, localNumber),
    [paisActivo.dialCode, localNumber]
  );

  const handleNumberChange = (raw: string) => {
    // Permite escribir con espacios o guiones cómodamente, pero limpia letras y calcula E.164
    const soloPermitido = raw.replace(/[^\d\s-]/g, '').slice(0, 16);
    const e164 = formatearTelefonoInternacional(paisActivo.dialCode, soloPermitido);
    onChangeLocalNumber(soloPermitido, e164);
  };

  const handleSelectCountry = (c: CountryDialCode) => {
    onChangeCountry(c);
    const e164 = formatearTelefonoInternacional(c.dialCode, localNumber);
    onChangeLocalNumber(localNumber, e164);
    setModalVisible(false);
    setBusqueda('');
  };

  const hasError = Boolean(errorText);
  const localLimpio = limpiarNumeroLocal(localNumber);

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
          styles.rowBox,
          focused && !hasError && styles.rowBoxFocused,
          hasError && styles.rowBoxError,
        ]}
      >
        <TouchableOpacity
          style={styles.countryBtn}
          onPress={() => setModalVisible(true)}
          accessibilityRole="button"
          accessibilityLabel={`Código de país ${paisActivo.name} ${paisActivo.dialCode}. Tocar para cambiar`}
        >
          <Text style={styles.isoTag}>{paisActivo.iso}</Text>
          <Text style={styles.dialCode}>{paisActivo.dialCode}</Text>
          <AppIcon name="chevronDown" size={14} color={THEME.textMuted} />
        </TouchableOpacity>

        <View style={styles.divider} />

        <TextInput
          style={styles.input}
          value={localNumber}
          onChangeText={handleNumberChange}
          placeholder={`Ej. ${paisActivo.example}`}
          placeholderTextColor={THEME.textSubtle}
          keyboardType="phone-pad"
          autoComplete="tel-national"
          returnKeyType="next"
          accessibilityLabel={`${label} (${paisActivo.name} ${paisActivo.dialCode})`}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            onBlur?.();
          }}
        />
      </View>

      {hasError ? (
        <Text style={styles.errorText} accessibilityRole="alert">
          {errorText}
        </Text>
      ) : localLimpio.length >= 7 ? (
        <Text style={styles.previewText}>
          Formato internacional guardado: {e164Preview}
        </Text>
      ) : (
        <Text style={styles.helperText}>
          Elige tu país ({paisActivo.name} {paisActivo.dialCode}) y escribe solo tu número local;
          limpiamos espacios y el 0 inicial automáticamente.
        </Text>
      )}

      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Código de país</Text>
              <TouchableOpacity
                style={styles.closeBtn}
                onPress={() => {
                  setModalVisible(false);
                  setBusqueda('');
                }}
                accessibilityRole="button"
                accessibilityLabel="Cerrar selector de país"
              >
                <AppIcon name="close" size={18} color={THEME.textTitle} />
              </TouchableOpacity>
            </View>

            <View style={styles.searchWrap}>
              <AppIcon name="search" size={16} color={THEME.textMuted} />
              <TextInput
                style={styles.searchInput}
                value={busqueda}
                onChangeText={setBusqueda}
                placeholder="Buscar país o código (ej. Colombia, Francia, +58)..."
                placeholderTextColor={THEME.textSubtle}
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            <ScrollView
              style={styles.listScroll}
              keyboardShouldPersistTaps="handled"
            >
              {paisesFiltrados.length === 0 ? (
                <Text style={styles.noMatch}>
                  No encontramos un país con "{busqueda}".
                </Text>
              ) : (
                paisesFiltrados.map((c) => {
                  const selected = c.iso === paisActivo.iso;
                  return (
                    <TouchableOpacity
                      key={c.iso}
                      style={[styles.countryRow, selected && styles.countryRowActive]}
                      onPress={() => handleSelectCountry(c)}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                    >
                      <View style={styles.isoPill}>
                        <Text style={styles.isoPillText}>{c.iso}</Text>
                      </View>
                      <Text
                        style={[
                          styles.countryName,
                          selected && styles.countryNameActive,
                        ]}
                      >
                        {c.name}
                      </Text>
                      <Text style={styles.countryDial}>{c.dialCode}</Text>
                      {selected && (
                        <AppIcon name="check" size={15} color={THEME.primary} />
                      )}
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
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
    color: THEME.dangerText,
  },
  rowBox: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: LAYOUT.minTapTarget + 2,
    backgroundColor: THEME.surface,
    borderWidth: 1.2,
    borderColor: THEME.borderUi,
    borderRadius: RADII.md,
    paddingHorizontal: 8,
  },
  rowBoxFocused: {
    borderColor: THEME.primary,
    borderWidth: 1.6,
  },
  rowBoxError: {
    borderColor: THEME.danger,
    backgroundColor: THEME.dangerTint,
  },
  countryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: LAYOUT.minTapTarget,
    paddingHorizontal: 6,
  },
  isoTag: {
    fontSize: 11.5,
    fontWeight: '700',
    color: THEME.primary,
    backgroundColor: THEME.surfaceSub,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  dialCode: {
    fontSize: 14,
    fontWeight: '700',
    color: THEME.textTitle,
  },
  divider: {
    width: 1,
    height: 24,
    backgroundColor: THEME.borderUi,
    marginHorizontal: 6,
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: THEME.textTitle,
    paddingVertical: 10,
    paddingHorizontal: 4,
  },
  helperText: {
    fontSize: 12,
    color: THEME.textMuted,
    marginTop: 5,
    lineHeight: 17,
  },
  previewText: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.successText,
    marginTop: 5,
  },
  errorText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: THEME.dangerText,
    marginTop: 5,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(13, 30, 58, 0.52)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '80%',
    backgroundColor: THEME.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    padding: 16,
    ...SHADOWS.card,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: THEME.textTitle,
  },
  closeBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADII.sm,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: THEME.background,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    borderRadius: RADII.md,
    paddingHorizontal: 10,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    minHeight: 42,
    fontSize: 14,
    color: THEME.textTitle,
  },
  listScroll: {
    maxHeight: 360,
  },
  noMatch: {
    padding: 16,
    fontSize: 13.5,
    color: THEME.textMuted,
    textAlign: 'center',
  },
  countryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: LAYOUT.minTapTarget,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: RADII.sm,
  },
  countryRowActive: {
    backgroundColor: THEME.surfaceSub,
  },
  isoPill: {
    width: 34,
    alignItems: 'center',
    backgroundColor: THEME.background,
    borderWidth: 1,
    borderColor: THEME.borderSoft,
    borderRadius: 4,
    paddingVertical: 2,
  },
  isoPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: THEME.primary,
  },
  countryName: {
    flex: 1,
    fontSize: 14,
    color: THEME.textBody,
  },
  countryNameActive: {
    fontWeight: '700',
    color: THEME.primary,
  },
  countryDial: {
    fontSize: 13.5,
    fontWeight: '700',
    color: THEME.textMuted,
  },
});
