import type { ThemeConfig } from './types';

/**
 * Default Reinvention Theme
 * Uses the design tokens from styles.css as the single source of truth.
 * Teal/gold: see --color-brand-teal, --color-brand-teal-pale, --color-gradient-end.
 *
 * Colors that become --color-<name> on the document root must use literal values here.
 * Using var(--color-text-secondary) etc. would set --color-text-secondary: var(--color-text-secondary)
 * and create a circular reference, so those variables would be unresolved.
 *
 * Ported from web/src/theme/themes.ts (the real RIAI shell).
 */
export const reinventionTheme: ThemeConfig = {
  id: 'reinvention',
  name: 'Reinvention AI',
  mode: 'light',
  colors: {
    // Brand colors — reference other tokens (different var name, no circle)
    primary: 'var(--color-brand-teal)',
    primaryHover: 'var(--color-brand-teal-hover)',
    primaryLight: 'var(--color-brand-teal-light)',
    secondary: 'var(--color-gradient-end)',
    secondaryHover: '#C69433',

    // Gradient colors
    gradientStart: 'var(--color-brand-teal)',
    gradientEnd: 'var(--color-gradient-end)',

    // Text colors — literals so --color-text-* are defined (avoids circular var() when theme is applied)
    textPrimary: '#1e163e',
    textSecondary: '#74777A',
    textTertiary: '#9ca3af',
    textInverse: '#ffffff',
    textAccent: 'var(--color-brand-teal)',
    textDefault: '#1e163e',
    textMuted: '#74777A',

    // Background colors
    bgDefault: '#fcfcfc',
    bgMuted: '#f5f8f8',
    bgSubtle: '#f5f8f8',
    bgElevated: '#fcfcfc',
    bgWhite: '#ffffff',
    bgOverlay: 'rgba(0, 0, 0, 0.5)',

    // Border colors
    borderDefault: '#dfe7e8',
    borderMuted: '#f3f4f6',
    borderFocus: 'var(--color-brand-teal)',
    borderSpecial: '#cfe5e7',

    // Status colors
    success: '#10b981',
    successLight: '#d1fae5',
    successText: '#065f46',
    warning: '#f59e0b',
    warningLight: '#fef3c7',
    warningText: '#92400e',
    danger: '#ef4444',
    dangerLight: '#fee2e2',
    dangerText: '#991b1b',
    info: '#3b82f6',
    infoLight: '#dbeafe',
    infoText: '#1e40af',
  },
  darkColors: {
    // Text colors for dark mode
    textPrimary: '#ffffff',
    textSecondary: '#a7adb4',
    textTertiary: '#6b7280',
    textInverse: '#1e163e',
    textDefault: '#ffffff',
    textMuted: '#a7adb4',

    // Background colors for dark mode
    bgDefault: '#14141f',
    bgMuted: '#1a1a27',
    bgSubtle: '#1a1a27',
    bgElevated: '#1a1a27',
    bgWhite: '#14141f',
    bgOverlay: 'rgba(0, 0, 0, 0.7)',

    // Border colors for dark mode
    borderDefault: '#2a3137',
    borderMuted: '#1f242a',
    borderSpecial: '#2d4449',
  },
  typography: {
    fontFamily: {
      primary: 'Inter, system-ui, -apple-system, sans-serif',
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
    textDefault: '#000000',
    textMuted: '#323232',

    // Background colors
    bgDefault: '#FFFFFF',
    bgMuted: '#F7F7F7',
    bgSubtle: '#F7F7F7',
    bgElevated: '#FFFFFF',
    bgWhite: '#FFFFFF',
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
  darkColors: {
    // Text colors for dark mode
    textPrimary: '#FFFFFF',
    textSecondary: '#B0B0B0',
    textTertiary: '#808080',
    textInverse: '#000000',
    textDefault: '#FFFFFF',
    textMuted: '#B0B0B0',

    // Background colors for dark mode
    bgDefault: '#1A1A1A',
    bgMuted: '#2A2A2A',
    bgSubtle: '#2A2A2A',
    bgElevated: '#2A2A2A',
    bgWhite: '#1A1A1A',
    bgOverlay: 'rgba(0, 0, 0, 0.7)',

    // Border colors for dark mode
    borderDefault: '#404040',
    borderMuted: '#2A2A2A',
    borderSpecial: '#5500AA',
  },
  typography: {
    fontFamily: {
      primary: 'Inter, system-ui, -apple-system, sans-serif',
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
