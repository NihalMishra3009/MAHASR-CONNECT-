export const COLORS = {
  brandPurple: '#7000F5',
  brandBlue: '#3045EE',
  brandCyan: '#00CFE8',
  primary: '#30229E',
  primaryHover: '#261A83',
  bg: '#FFFFFF',
  bgSecondary: '#F5F5FA',
  card: '#FFFFFF',
  elevated: '#F5F5FA',
  border: '#E5E7EF',
  borderSubtle: '#E5E7EF',
  controlBorder: '#85859C',
  surfaceTint: '#EDE9FE',
  accent: '#30229E',
  accentMuted: 'rgba(237, 233, 254, 0.14)',
  accentBorder: 'rgba(48, 34, 158, 0.35)',
  textPrimary: '#101035',
  textSecondary: '#5F647D',
  textMuted: '#5F647D',
  warning: '#92400E',
  warningMuted: 'rgba(254, 243, 199, 0.16)',
  error: '#B91C1C',
  errorMuted: 'rgba(254, 226, 226, 0.16)',
  success: '#166534',
  successMuted: 'rgba(220, 252, 231, 0.16)',
  info: '#1D4ED8',
  infoMuted: 'rgba(219, 234, 254, 0.16)',
  mint: '#50F5BB',
  peach: '#FFC49E',
  white: '#FFFFFF',
  black: '#000000',
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const RADII = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

export const TYPOGRAPHY = {
  hero: { fontSize: 28, fontWeight: '700' as const, letterSpacing: -0.5 },
  h1: { fontSize: 22, fontWeight: '700' as const, letterSpacing: -0.3 },
  h2: { fontSize: 18, fontWeight: '600' as const, letterSpacing: -0.2 },
  h3: { fontSize: 15, fontWeight: '600' as const },
  body: { fontSize: 14, fontWeight: '400' as const, lineHeight: 20 },
  bodyMedium: { fontSize: 14, fontWeight: '500' as const },
  caption: { fontSize: 12, fontWeight: '500' as const },
  micro: { fontSize: 10, fontWeight: '600' as const, letterSpacing: 0.6 },
} as const;

export const SHADOWS = {
  card: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 6,
  },
  elevated: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.36,
    shadowRadius: 18,
    elevation: 10,
  },
} as const;
