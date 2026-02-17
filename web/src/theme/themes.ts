import type { ThemeConfig } from './types';

/**
 * Default Reinvention Theme
 * Based on the login screen design provided
 */
export const reinventionTheme: ThemeConfig = {
  id: 'reinvention',
  name: 'Reinvention AI',
  mode: 'light',
  colors: {
    // Brand colors - Reinvention gradient
    primary: '#46AFB8',
    primaryHover: '#3D9BA3',
    primaryLight: '#5BC0C8',
    secondary: '#D9A439',
    secondaryHover: '#C69433',

    // Gradient colors - signature Reinvention gradient
    gradientStart: '#46AFB8',
    gradientEnd: '#D9A439',

    // Text colors
    textPrimary: '#000000',
    textSecondary: '#74777A',
    textTertiary: '#1D163D',
    textInverse: '#FFFFFF',
    textAccent: '#46AFB8',

    // Background colors - subtle cream/beige
    bgDefault: '#FBFBF8',
    bgMuted: '#F5F5F2',
    bgElevated: '#FFFFFF',
    bgOverlay: 'rgba(0, 0, 0, 0.5)',

    // Border colors
    borderDefault: '#E5E7EB',
    borderMuted: '#F3F4F6',
    borderFocus: '#46AFB8',
    borderSpecial: '#CFE5E7',

    // Status colors
    success: '#10B981',
    successLight: '#D1FAE5',
    successText: '#065F46',
    warning: '#F59E0B',
    warningLight: '#FEF3C7',
    warningText: '#92400E',
    danger: '#EF4444',
    dangerLight: '#FEE2E2',
    dangerText: '#991B1B',
    info: '#3B82F6',
    infoLight: '#DBEAFE',
    infoText: '#1E40AF',
  },
  typography: {
    fontFamily: {
      primary: 'Graphik, system-ui, -apple-system, sans-serif',
    },
    fontSize: {
      hero: '5.2rem',
      h1: '1.949375rem',
      h2: '1.875rem',
      h3: '1.125rem',
      subheading: '0.95rem',
      bodyLg: '0.875rem',
      bodyMd: '0.875rem',
      bodySm: '0.75rem',
      caption: '0.875rem',
      helper: '0.75rem',
    },
  },
  spacing: {
    xs: '0.25rem',
    sm: '0.5rem',
    md: '1rem',
    lg: '1.5rem',
    xl: '2rem',
    xxl: '2.5rem',
    default: '2rem',
    large: '4rem',
    xlarge: '6rem',
  },
  borderRadius: {
    sm: '4px',
    md: '8px',
    lg: '12px',
    xl: '16px',
  },
};

/**
 * Accenture Theme Example
 * Example tenant-specific theme
 */
export const accentureTheme: ThemeConfig = {
  id: 'accenture',
  name: 'Accenture',
  mode: 'light',
  colors: {
    // Brand colors - Accenture purple
    primary: '#A100FF',
    primaryHover: '#8A00D9',
    primaryLight: '#B833FF',
    secondary: '#00D4FF',
    secondaryHover: '#00B8E0',

    // Gradient colors
    gradientStart: '#A100FF',
    gradientEnd: '#00D4FF',

    // Text colors
    textPrimary: '#000000',
    textSecondary: '#323232',
    textTertiary: '#666666',
    textInverse: '#FFFFFF',
    textAccent: '#A100FF',

    // Background colors
    bgDefault: '#FFFFFF',
    bgMuted: '#F7F7F7',
    bgElevated: '#FFFFFF',
    bgOverlay: 'rgba(0, 0, 0, 0.5)',

    // Border colors
    borderDefault: '#E0E0E0',
    borderMuted: '#F0F0F0',
    borderFocus: '#A100FF',
    borderSpecial: '#E6CCFF',

    // Status colors
    success: '#00D600',
    successLight: '#E6FFE6',
    successText: '#008000',
    warning: '#FFA500',
    warningLight: '#FFF4E6',
    warningText: '#CC8400',
    danger: '#FF0000',
    dangerLight: '#FFE6E6',
    dangerText: '#CC0000',
    info: '#0099FF',
    infoLight: '#E6F5FF',
    infoText: '#0066CC',
  },
  typography: {
    fontFamily: {
      primary: 'Graphik, system-ui, -apple-system, sans-serif',
    },
    fontSize: {
      hero: '5.2rem',
      h1: '1.949375rem',
      h2: '1.875rem',
      h3: '1.125rem',
      subheading: '0.95rem',
      bodyLg: '0.875rem',
      bodyMd: '0.875rem',
      bodySm: '0.75rem',
      caption: '0.875rem',
      helper: '0.75rem',
    },
  },
  spacing: {
    xs: '0.25rem',
    sm: '0.5rem',
    md: '1rem',
    lg: '1.5rem',
    xl: '2rem',
    xxl: '2.5rem',
    default: '2rem',
    large: '4rem',
    xlarge: '6rem',
  },
  borderRadius: {
    sm: '4px',
    md: '8px',
    lg: '12px',
    xl: '16px',
  },
};

/**
 * Default theme (falls back to Reinvention)
 */
export const defaultTheme: ThemeConfig = reinventionTheme;

/**
 * Theme registry - add new tenant themes here
 */
export const themes: Record<string, ThemeConfig> = {
  default: defaultTheme,
  reinvention: reinventionTheme,
  accenture: accentureTheme,
};

/**
 * Get theme by tenant ID
 */
export const getThemeByTenant = (tenantId: string): ThemeConfig => {
  return themes[tenantId] || defaultTheme;
};
