export const COLORS = {
  bg: '#090E16',
  bgSecondary: '#142333',
  card: '#172B3A',
  elevated: '#203448',
  border: '#253D52',
  borderSubtle: '#1B3042',
  accent: '#69D6B0',
  accentMuted: 'rgba(105, 214, 176, 0.14)',
  accentBorder: 'rgba(105, 214, 176, 0.35)',
  textPrimary: '#F0F4F8',
  textSecondary: '#9AAAB8',
  textMuted: '#6D8193',
  warning: '#F5B041',
  warningMuted: 'rgba(245, 176, 65, 0.16)',
  error: '#F06464',
  errorMuted: 'rgba(240, 100, 100, 0.16)',
  success: '#69D6B0',
  successMuted: 'rgba(105, 214, 176, 0.16)',
  info: '#5AB2F7',
  infoMuted: 'rgba(90, 178, 247, 0.16)',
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
