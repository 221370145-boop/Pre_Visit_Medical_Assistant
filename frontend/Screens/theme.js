/**
 * PVMA Professional Medical Design System
 * Clean, clinical, trustworthy healthcare theme
 */

// Medical Blue/Teal Color Palette
export const Colors = {
  // Primary - Medical Blue/Teal
  primary: '#0891B2',          // Teal/Cyan
  primaryDark: '#0E7490',
  primaryLight: '#22D3EE',
  primaryMuted: '#E0F7FA',     // Very light teal tint
  primaryGradientStart: '#0891B2',
  primaryGradientEnd: '#06B6D4',

  // Secondary - Healthcare Blue
  secondary: '#0284C7',
  secondaryDark: '#0369A1',
  secondaryLight: '#38BDF8',
  secondaryMuted: '#E0F2FE',

  // Light Mode Backgrounds
  background: '#F8FAFC',       // Clean light gray
  backgroundWhite: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceLight: '#F1F5F9',
  surfaceElevated: '#FFFFFF',
  surfaceHover: '#E2E8F0',

  // Card Styles
  card: '#FFFFFF',
  cardBorder: '#E2E8F0',
  cardShadow: 'rgba(0, 0, 0, 0.06)',

  // Text Colors (Light Mode)
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textTertiary: '#64748B',
  textMuted: '#94A3B8',
  textInverse: '#FFFFFF',

  // Semantic Colors
  success: '#10B981',
  successLight: '#D1FAE5',
  successDark: '#059669',
  warning: '#F59E0B',
  warningLight: '#FEF3C7',
  warningDark: '#D97706',
  error: '#EF4444',
  errorLight: '#FEE2E2',
  errorDark: '#DC2626',
  info: '#3B82F6',
  infoLight: '#DBEAFE',
  infoDark: '#2563EB',

  // Borders & Dividers
  border: '#E2E8F0',
  borderLight: '#F1F5F9',
  borderFocus: '#0891B2',
  divider: '#E2E8F0',

  // Input States
  inputBg: '#FFFFFF',
  inputBorder: '#CBD5E1',
  inputBorderFocus: '#0891B2',
  inputPlaceholder: '#94A3B8',

  // Overlays
  overlay: 'rgba(15, 23, 42, 0.5)',
  overlayLight: 'rgba(15, 23, 42, 0.3)',

  // Status Colors
  online: '#10B981',
  offline: '#94A3B8',
  busy: '#F59E0B',

  // SOAP Note Colors
  soapS: { bg: '#DBEAFE', text: '#1D4ED8', border: '#3B82F6' },
  soapO: { bg: '#D1FAE5', text: '#047857', border: '#10B981' },
  soapA: { bg: '#FEF3C7', text: '#B45309', border: '#F59E0B' },
  soapP: { bg: '#E0E7FF', text: '#4338CA', border: '#6366F1' },
};

// Typography Scale
export const Typography = {
  // Headlines
  h1: { fontSize: 32, fontWeight: '700', letterSpacing: -0.5 },
  h2: { fontSize: 26, fontWeight: '600', letterSpacing: -0.3 },
  h3: { fontSize: 22, fontWeight: '600' },
  h4: { fontSize: 18, fontWeight: '600' },

  // Body Text
  body: { fontSize: 16, fontWeight: '400', lineHeight: 24 },
  bodyMedium: { fontSize: 16, fontWeight: '500' },
  bodySemiBold: { fontSize: 16, fontWeight: '600' },
  bodyLarge: { fontSize: 18, fontWeight: '400', lineHeight: 28 },

  // Captions & Small Text
  caption: { fontSize: 14, fontWeight: '400', lineHeight: 20 },
  captionMedium: { fontSize: 14, fontWeight: '500' },
  small: { fontSize: 12, fontWeight: '400' },
  smallMedium: { fontSize: 12, fontWeight: '500' },
  tiny: { fontSize: 10, fontWeight: '500', letterSpacing: 0.5 },

  // Special
  button: { fontSize: 16, fontWeight: '600' },
  label: { fontSize: 14, fontWeight: '500' },
};

// Spacing Scale (8px grid)
export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
  huge: 48,
  massive: 64,
};

// Border Radius
export const BorderRadius = {
  sm: 6,
  md: 8,
  lg: 12,
  xl: 16,
  xxl: 20,
  xxxl: 24,
  round: 9999,
};

// Shadows (Soft, professional)
export const Shadows = {
  sm: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  md: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  lg: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 5,
  },
  xl: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 24,
    elevation: 8,
  },
  colored: (color) => ({
    shadowColor: color,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 4,
  }),
};

// Common Component Styles
export const CommonStyles = {
  // Cards
  card: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    ...Shadows.md,
  },

  // Inputs
  input: {
    backgroundColor: Colors.inputBg,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.base,
    paddingHorizontal: Spacing.base,
    fontSize: 16,
    color: Colors.textPrimary,
    borderWidth: 1.5,
    borderColor: Colors.inputBorder,
  },
  inputFocused: {
    borderColor: Colors.primary,
    backgroundColor: Colors.surface,
  },

  // Buttons
  buttonPrimary: {
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.base,
    paddingHorizontal: Spacing.xl,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonSecondary: {
    backgroundColor: Colors.surface,
    paddingVertical: Spacing.base,
    paddingHorizontal: Spacing.xl,
    borderRadius: BorderRadius.md,
    borderWidth: 1.5,
    borderColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    color: Colors.textInverse,
    fontSize: 16,
    fontWeight: '600',
  },

  // Avatar
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: Colors.primary,
    fontSize: 16,
    fontWeight: '600',
  },

  // Divider
  divider: {
    height: 1,
    backgroundColor: Colors.divider,
  },

  // Row Layout
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rowSpaced: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  // Center Content
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Flex
  flex1: { flex: 1 },
};

// Animation Durations
export const Animation = {
  instant: 100,
  fast: 150,
  normal: 250,
  slow: 350,
  slower: 500,
};

// Get greeting based on time
export const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
};

export default {
  Colors,
  Typography,
  Spacing,
  BorderRadius,
  Shadows,
  CommonStyles,
  Animation,
  getGreeting,
};
