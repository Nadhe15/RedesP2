// src/components/BottomTabBar.tsx
/**
 * Barra de Navegación Inferior — ATRIL v5.0 (UX-06 — Videos v14 y v35).
 * - Destinos puros con ícono SVG consistente + etiqueta corta (sin botones de acción).
 * - Estado activo combina forma (pill + ícono relleno) y color, sin salto vertical (`activeDot` eliminado).
 * - Atributos ARIA `accessibilityRole="tab"` + `accessibilityState={{ selected }}`, áreas táctiles >= 44px.
 */
import React from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import THEME, { LAYOUT, RADII } from '../constants/theme';
import AppIcon, { IconName } from './AppIcon';

export type StudentTabKey = 'profesores' | 'muro' | 'chat' | 'perfil';
export type TeacherTabKey = 'perfil' | 'muro' | 'chat';

interface TabDef<T extends string> {
  key: T;
  label: string;
  icon: IconName;
}

const STUDENT_TABS: TabDef<StudentTabKey>[] = [
  { key: 'profesores', label: 'Profesores', icon: 'music' },
  { key: 'muro', label: 'Muro', icon: 'compass' },
  { key: 'chat', label: 'Mensajes', icon: 'chat' },
  { key: 'perfil', label: 'Mi Perfil', icon: 'user' },
];

const TEACHER_TABS: TabDef<TeacherTabKey>[] = [
  { key: 'perfil', label: 'Mi Perfil', icon: 'user' },
  { key: 'muro', label: 'Muro', icon: 'compass' },
  { key: 'chat', label: 'Mensajes', icon: 'chat' },
];

interface StudentBottomTabBarProps {
  variant: 'student';
  activeTab: StudentTabKey;
  onSelectTab: (tab: StudentTabKey) => void;
}

interface TeacherBottomTabBarProps {
  variant: 'teacher';
  activeTab: TeacherTabKey;
  onSelectTab: (tab: TeacherTabKey) => void;
}

export type BottomTabBarProps = StudentBottomTabBarProps | TeacherBottomTabBarProps;

export default function BottomTabBar(props: BottomTabBarProps) {
  const tabs: TabDef<string>[] =
    props.variant === 'student' ? STUDENT_TABS : TEACHER_TABS;

  return (
    <View style={styles.outerWrapper} accessibilityRole="tablist">
      <View style={styles.innerContainer}>
        {tabs.map((tab) => {
          const isActive = props.activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={styles.tabButton}
              activeOpacity={0.78}
              accessibilityRole="tab"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected: isActive }}
              onPress={() => {
                if (props.variant === 'student') {
                  props.onSelectTab(tab.key as StudentTabKey);
                } else {
                  props.onSelectTab(tab.key as TeacherTabKey);
                }
              }}
            >
              <View style={[styles.iconPill, isActive && styles.iconPillActive]}>
                <AppIcon
                  name={tab.icon}
                  size={19}
                  color={isActive ? THEME.primary : THEME.textMuted}
                  filled={isActive}
                />
              </View>
              <Text style={[styles.tabLabel, isActive && styles.tabLabelActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerWrapper: {
    backgroundColor: THEME.surface,
    borderTopWidth: 1,
    borderTopColor: THEME.borderUi,
    paddingBottom: Platform.OS === 'android' ? 14 : 8,
    paddingTop: 6,
  },
  innerContainer: {
    width: '100%',
    maxWidth: LAYOUT.maxWidth,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 12,
  },
  tabButton: {
    flex: 1,
    minHeight: LAYOUT.minTapTarget,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  iconPill: {
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    marginBottom: 3,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  iconPillActive: {
    backgroundColor: THEME.surfaceSub,
    borderColor: THEME.primary,
  },
  tabLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: THEME.textMuted,
  },
  tabLabelActive: {
    fontWeight: '700',
    color: THEME.primary,
  },
});
