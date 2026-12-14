// src/components/SkeletonLoader.tsx
/**
 * Skeleton Loaders animados con pulso suave (UX-04 — Videos v01, v02, v07, v27).
 * Sustituye pantallas en blanco y spinners genéricos en cargas asíncronas de Supabase.
 */
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import THEME, { RADII, SHADOWS } from '../constants/theme';

export interface SkeletonCardListProps {
  count?: number;
  compact?: boolean;
}

export default function SkeletonCardList({
  count = 3,
  compact = false,
}: SkeletonCardListProps) {
  const pulse = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: false,
        }),
        Animated.timing(pulse, {
          toValue: 0.45,
          duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: false,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <View style={styles.list} accessibilityLabel="Cargando información">
      {Array.from({ length: count }).map((_, idx) => (
        <View key={idx} style={styles.card}>
          <View style={styles.topRow}>
            <Animated.View style={[styles.avatar, { opacity: pulse }]} />
            <View style={styles.linesCol}>
              <Animated.View style={[styles.lineTitle, { opacity: pulse }]} />
              <Animated.View style={[styles.lineSub, { opacity: pulse }]} />
            </View>
          </View>
          {!compact && (
            <>
              <Animated.View style={[styles.lineFull, { opacity: pulse }]} />
              <Animated.View style={[styles.lineMedium, { opacity: pulse }]} />
            </>
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 12,
  },
  card: {
    backgroundColor: THEME.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: THEME.borderSoft,
    padding: 16,
    gap: 10,
    ...SHADOWS.subtle,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: RADII.md,
    backgroundColor: THEME.skeletonBase,
  },
  linesCol: {
    flex: 1,
    gap: 7,
  },
  lineTitle: {
    height: 14,
    width: '62%',
    borderRadius: 6,
    backgroundColor: THEME.skeletonBase,
  },
  lineSub: {
    height: 11,
    width: '40%',
    borderRadius: 6,
    backgroundColor: THEME.skeletonBase,
  },
  lineFull: {
    height: 11,
    width: '94%',
    borderRadius: 6,
    backgroundColor: THEME.skeletonBase,
  },
  lineMedium: {
    height: 11,
    width: '70%',
    borderRadius: 6,
    backgroundColor: THEME.skeletonBase,
  },
});
