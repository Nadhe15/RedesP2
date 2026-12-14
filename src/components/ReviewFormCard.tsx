// src/components/ReviewFormCard.tsx
/**
 * Formulario reutilizable de Reseñas y Valoraciones (1 a 5 estrellas + comentario) — ATRIL v5.0
 * Compartido entre TeacherReviewsSection y ChatRoomScreen (UX-02, UX-03, UX-05).
 * - Targets de estrellas de 44×44 px.
 * - Label fijo arriba, contador X / 500, validación mínima de 5 caracteres y feedback de 3 estados.
 */
import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import THEME, { LAYOUT, RADII } from '../constants/theme';
import AppIcon from './AppIcon';
import AppButton from './AppButton';

const ETIQUETA_ESTRELLAS: Record<number, string> = {
  1: 'Necesita mejorar',
  2: 'Regular',
  3: 'Buena clase',
  4: 'Muy buena clase',
  5: 'Excelente clase',
};

export interface ReviewFormCardProps {
  title: string;
  calificacion: number;
  comentario: string;
  areaSeleccionada: string;
  areasDisponibles?: string[];
  enviando: boolean;
  errorTexto?: string | null;
  submitLabel: string;
  onChangeCalificacion: (n: number) => void;
  onChangeComentario: (txt: string) => void;
  onChangeArea?: (area: string) => void;
  onSubmit: () => void | Promise<void>;
  onCancel: () => void;
}

export default function ReviewFormCard({
  title,
  calificacion,
  comentario,
  areaSeleccionada,
  areasDisponibles = [],
  enviando,
  errorTexto,
  submitLabel,
  onChangeCalificacion,
  onChangeComentario,
  onChangeArea,
  onSubmit,
  onCancel,
}: ReviewFormCardProps) {
  const [focused, setFocused] = useState(false);
  const chars = comentario.trim().length;
  const comentarioValido = chars >= 5 && chars <= 500;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>{title}</Text>
        <TouchableOpacity
          onPress={onCancel}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={styles.cancelTap}
          accessibilityRole="button"
          accessibilityLabel="Cancelar reseña"
        >
          <Text style={styles.cancelText}>Cancelar</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.fieldLabel}>Calificación (1 a 5 estrellas)</Text>
      <View style={styles.starsRow}>
        {[1, 2, 3, 4, 5].map((n) => {
          const active = n <= calificacion;
          return (
            <TouchableOpacity
              key={n}
              style={[styles.starBtn, active && styles.starBtnActive]}
              onPress={() => onChangeCalificacion(n)}
              accessibilityRole="button"
              accessibilityLabel={`Calificar con ${n} ${n === 1 ? 'estrella' : 'estrellas'}`}
              accessibilityState={{ selected: n === calificacion }}
            >
              <AppIcon
                name={active ? 'starFilled' : 'star'}
                size={22}
                color={active ? '#D97706' : THEME.borderStrong}
              />
            </TouchableOpacity>
          );
        })}
        <Text style={styles.starCaption}>
          {calificacion}/5 · {ETIQUETA_ESTRELLAS[calificacion] || ''}
        </Text>
      </View>

      {areasDisponibles.length > 1 && onChangeArea && (
        <View style={styles.areaBlock}>
          <Text style={styles.fieldLabel}>Cátedra cursada</Text>
          <View style={styles.chipsRow}>
            {areasDisponibles.map((area) => {
              const selected = area === areaSeleccionada;
              return (
                <TouchableOpacity
                  key={area}
                  style={[styles.areaChip, selected && styles.areaChipActive]}
                  onPress={() => onChangeArea(area)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                >
                  <Text style={[styles.areaChipText, selected && styles.areaChipTextActive]}>
                    {area}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}

      <View style={styles.commentHeader}>
        <Text style={[styles.fieldLabel, focused && styles.fieldLabelFocused]}>
          Comentario sobre tu clase
        </Text>
        <Text style={[styles.counter, chars > 0 && chars < 5 && styles.counterWarn]}>
          {comentario.length} / 500
        </Text>
      </View>

      <TextInput
        style={[
          styles.textArea,
          focused && styles.textAreaFocused,
          Boolean(errorTexto) && styles.textAreaError,
        ]}
        value={comentario}
        onChangeText={onChangeComentario}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder="Ej. Excelente claridad técnica en embocadura y repertorio online..."
        placeholderTextColor={THEME.textSubtle}
        multiline
        maxLength={500}
        accessibilityLabel="Comentario sobre tu clase"
      />
      <Text style={styles.helperText}>
        Mínimo 5 caracteres. Tu opinión ayuda a otros estudiantes de Fundaoboe.
      </Text>

      {errorTexto ? (
        <Text style={styles.errorText} accessibilityRole="alert">
          {errorTexto}
        </Text>
      ) : null}

      <AppButton
        label={submitLabel}
        variant="primary"
        icon="check"
        fullWidth
        loading={enviando}
        loadingLabel="Publicando reseña..."
        disabled={!comentarioValido || enviando}
        onPress={onSubmit}
        style={{ marginTop: 10 }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: THEME.surfaceSub,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    borderRadius: RADII.md,
    padding: 14,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: THEME.textTitle,
  },
  cancelTap: {
    minHeight: LAYOUT.minTapTarget,
    minWidth: LAYOUT.minTapTarget,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  cancelText: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.textMuted,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.textTitle,
    marginBottom: 6,
  },
  fieldLabelFocused: {
    color: THEME.primary,
  },
  starsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
  },
  starBtn: {
    width: LAYOUT.minTapTarget,
    height: LAYOUT.minTapTarget,
    borderRadius: RADII.sm,
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    alignItems: 'center',
    justifyContent: 'center',
  },
  starBtnActive: {
    backgroundColor: THEME.goldSoft,
    borderColor: THEME.gold,
  },
  starCaption: {
    fontSize: 12.5,
    fontWeight: '600',
    color: THEME.textMuted,
    marginLeft: 4,
  },
  areaBlock: {
    marginBottom: 12,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  areaChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.borderUi,
  },
  areaChipActive: {
    backgroundColor: THEME.primary,
    borderColor: THEME.primary,
  },
  areaChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.textBody,
  },
  areaChipTextActive: {
    color: THEME.surface,
  },
  commentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  counter: {
    fontSize: 11.5,
    fontWeight: '600',
    color: THEME.textMuted,
    marginBottom: 6,
  },
  counterWarn: {
    color: THEME.warnText,
  },
  textArea: {
    backgroundColor: THEME.surface,
    borderWidth: 1.25,
    borderColor: THEME.borderUi,
    borderRadius: RADII.md,
    padding: 12,
    minHeight: 84,
    fontSize: 14,
    color: THEME.textBody,
    textAlignVertical: 'top',
  },
  textAreaFocused: {
    borderColor: THEME.borderFocus,
    borderWidth: 1.75,
  },
  textAreaError: {
    borderColor: THEME.danger,
  },
  helperText: {
    fontSize: 11.5,
    color: THEME.textMuted,
    marginTop: 5,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.danger,
    marginTop: 6,
  },
});
