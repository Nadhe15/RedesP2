// src/screens/SplashScreen.tsx
/**
 * Pantalla de Bienvenida — ATRIL v5.0 (UX-01, UX-06, UX-07).
 * - Contenedor centrado con `maxWidth` para Expo Web.
 * - Ícono SVG limpio en lugar de emoji, tokens de diseño y entrada suave con easing.
 */
import React, { useEffect, useRef } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  SafeAreaView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import THEME, { LAYOUT, RADII } from '../constants/theme';
import AppIcon from '../components/AppIcon';
import AppButton from '../components/AppButton';

export interface SplashScreenProps {
  onEnter: () => void;
}

export default function SplashScreen({ onEnter }: SplashScreenProps) {
  const fade = useRef(new Animated.Value(0)).current;
  const slide = useRef(new Animated.Value(12)).current;

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => {
        if (!active) return;
        if (reduced) {
          fade.setValue(1);
          slide.setValue(0);
          return;
        }
        Animated.parallel([
          Animated.timing(fade, {
            toValue: 1,
            duration: 380,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: false,
          }),
          Animated.timing(slide, {
            toValue: 0,
            duration: 380,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: false,
          }),
        ]).start();
      })
      .catch(() => {
        fade.setValue(1);
        slide.setValue(0);
      });
    return () => {
      active = false;
    };
  }, [fade, slide]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <Animated.View
          style={[
            styles.centerBlock,
            { opacity: fade, transform: [{ translateY: slide }] },
          ]}
        >
          <View style={styles.logoEmblem}>
            <AppIcon name="music" size={28} color={THEME.gold} />
            <Text style={styles.logoText}>A T R I L</Text>
          </View>

          <View style={styles.goldBadge}>
            <Text style={styles.goldBadgeText}>FUNDAOBOE · FORMACIÓN MUSICAL</Text>
          </View>

          <Text style={styles.tagline}>
            Plataforma de vinculación académica y cátedras musicales verificadas por Fundaoboe.
          </Text>
        </Animated.View>

        <View style={styles.bottomBlock}>
          <AppButton
            label="Ingresar a la plataforma"
            variant="primary"
            fullWidth
            onPress={onEnter}
            style={styles.enterBtn}
          />

          <Text style={styles.footerNote}>
            Fundaoboe & Universidad Simón Bolívar
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: THEME.navy,
    paddingTop: Platform.OS === 'android' ? RNStatusBar.currentHeight : 0,
  },
  container: {
    flex: 1,
    width: '100%',
    maxWidth: LAYOUT.authMaxWidth,
    alignSelf: 'center',
    backgroundColor: THEME.navy,
    paddingHorizontal: 28,
    paddingVertical: 36,
    justifyContent: 'space-between',
  },
  centerBlock: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoEmblem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 26,
    paddingVertical: 16,
    borderRadius: RADII.lg,
    borderWidth: 1.5,
    borderColor: THEME.gold,
    backgroundColor: THEME.navySurface,
    marginBottom: 20,
  },
  logoText: {
    color: THEME.surface,
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: 4,
  },
  goldBadge: {
    backgroundColor: THEME.gold,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: RADII.sm,
    marginBottom: 18,
  },
  goldBadgeText: {
    color: THEME.navy,
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.7,
    textAlign: 'center',
  },
  tagline: {
    color: THEME.surfaceSub,
    fontSize: 14.5,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 360,
    fontWeight: '400',
  },
  bottomBlock: {
    width: '100%',
    maxWidth: 380,
    alignSelf: 'center',
    alignItems: 'center',
  },
  enterBtn: {
    borderWidth: 1.5,
    borderColor: THEME.gold,
    marginBottom: 14,
  },
  footerNote: {
    color: THEME.surfaceSub,
    fontSize: 12,
    fontWeight: '500',
    textAlign: 'center',
  },
});
