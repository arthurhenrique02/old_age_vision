export const colors = {
  primary: '#1A73E8',       // Azul — ações principais
  primaryDark: '#1557B0',
  success: '#34A853',       // Verde — confirmações
  warning: '#FBBC04',       // Amarelo — avisos
  danger: '#EA4335',        // Vermelho — alertas e riscos
  neutralLight: '#F5F5F5',
  neutralMid: '#9E9E9E',
  neutralDark: '#212121',
  white: '#FFFFFF',
  background: '#F8F9FA',
  surface: '#FFFFFF',
  border: '#E0E0E0',
  textPrimary: '#212121',
  textSecondary: '#616161',
  textDisabled: '#9E9E9E',
} as const;

export const typography = {
  title: { fontSize: 24, fontWeight: '700' as const, lineHeight: 32 },
  subtitle: { fontSize: 18, fontWeight: '600' as const, lineHeight: 26 },
  body: { fontSize: 16, fontWeight: '400' as const, lineHeight: 24 },
  caption: { fontSize: 14, fontWeight: '400' as const, lineHeight: 20 },
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const borderRadius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
} as const;

// Alvos de toque mínimos para acessibilidade (WCAG 2.1 / RNF01)
export const touchTarget = {
  minHeight: 56,
  minWidth: 56,
} as const;
