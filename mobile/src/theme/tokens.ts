export const BRAND_GRADIENT = {
  colors: ['#7000F5', '#3045EE', '#00CFE8'] as const,
  locations: [0, 0.5, 1] as const,
  start: { x: 0, y: 0.2 },
  end: { x: 1, y: 0.8 },
} as const;

export const COLORS = {
  // Official PRAVAHA Surfaces & Brand Palette
  bg: '#FFFFFF',
  bgSecondary: '#F5F5FA',
  card: '#FFFFFF',
  elevated: '#FFFFFF',
  border: '#E5E7EF',
  borderSubtle: '#E5E7EF',
  controlBorder: '#85859C',
  surfaceTint: '#EDE9FE',

  // Primary & Brand Gradient Stops
  brandPurple: '#7000F5',
  brandBlue: '#3045EE',
  brandCyan: '#00CFE8',
  primary: '#30229E',
  primaryHover: '#261A83',
  onPrimary: '#FFFFFF',
  accent: '#30229E',
  accentMuted: '#EDE9FE',
  accentBorder: 'rgba(48, 34, 158, 0.28)',

  // Supporting Illustration Accents
  mint: '#50F5BB',
  peach: '#FFC49E',

  // Typography
  textPrimary: '#101035',
  textSecondary: '#5F647D',
  textMuted: '#5F647D',

  // Semantic Colours (WCAG AA paired)
  warning: '#92400E',
  warningMuted: '#FEF3C7',
  error: '#B91C1C',
  errorMuted: '#FEE2E2',
  success: '#166534',
  successMuted: '#DCFCE7',
  info: '#1D4ED8',
  infoMuted: '#DBEAFE',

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
    shadowColor: '#101035',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  elevated: {
    shadowColor: '#101035',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 5,
  },
} as const;
