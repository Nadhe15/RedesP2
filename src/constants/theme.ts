// src/constants/theme.ts
/**
 * Sistema de Diseño Centralizado — ATRIL v5.0 (Tokens Semánticos WCAG AA — UX-06)
 * Preserva intacta la identidad visual Fundaoboe (Navy + Azul Rey + Oro),
 * incorporando tokens consistentes de espaciado, radios, tipografía, sombras y layout.
 */
export const THEME = {
  primary: '#0047AB', // Azul Rey institucional
  primaryHover: '#003580',
  navy: '#0A192F', // Azul Marino Profundo
  navySurface: '#132744', // Superficie elevada sobre Navy (reemplaza primaryHover estático)
  background: '#F4F7FC',
  surface: '#FFFFFF',
  surfaceSub: '#EBF2FA',
  gold: '#FFBF00',
  goldSoft: '#FFF8E1',

  // Estados Semánticos — Éxito
  success: '#047857',
  successTint: '#D1FAE5',
  successText: '#065F46',

  // Estados Semánticos — Peligro / Error
  danger: '#C81E1E',
  dangerTint: '#FEE2E2',
  dangerText: '#991B1B',

  // Estados Semánticos — Advertencia / Pendiente
  warnBorder: '#D97706',
  warnTint: '#FEF3C7',
  warnText: '#92400E',

  // Tipografía de Alto Contraste AA
  textTitle: '#0A192F',
  textBody: '#1E293B',
  textMuted: '#475569',
  textSubtle: '#64748B',

  // Bordes y Divisores (suavizados para eliminar cajas pesadas anidadas)
  borderUi: '#CBD5E1',
  borderStrong: '#94A3B8',
  borderSoft: '#E2E8F0',
  borderFocus: '#0047AB',

  // Skeleton
  skeletonBase: '#E2E8F0',
  skeletonHighlight: '#F1F5F9',
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
} as const;

export const RADII = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;

export const TYPOGRAPHY = {
  h1: { fontSize: 22, fontWeight: '700' as const, lineHeight: 28 },
  h2: { fontSize: 17, fontWeight: '700' as const, lineHeight: 23 },
  h3: { fontSize: 15, fontWeight: '700' as const, lineHeight: 20 },
  label: { fontSize: 13, fontWeight: '600' as const, lineHeight: 18 },
  body: { fontSize: 14, fontWeight: '400' as const, lineHeight: 20 },
  caption: { fontSize: 12, fontWeight: '500' as const, lineHeight: 17 },
  micro: { fontSize: 11, fontWeight: '600' as const, lineHeight: 15 },
} as const;

export const LAYOUT = {
  maxWidth: 820,
  authMaxWidth: 580,
  minTapTarget: 44,
} as const;

export const SHADOWS = {
  card: {
    shadowColor: '#0A192F',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  subtle: {
    shadowColor: '#0A192F',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
} as const;

export const COLORS = THEME;
export type ThemeColors = typeof THEME;
export default THEME;
