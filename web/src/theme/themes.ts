import type { ThemeConfig } from './types';

/**
 * Default Reinvention Theme
 * Uses design tokens from tokens.scss as single source of truth.
 * Teal/gold hex values: see --color-brand-teal, --color-brand-teal-pale, --color-gradient-end in library/styles/tokens.scss.
 */
export const reinventionTheme: ThemeConfig = {
  id: 'reinvention',
  name: 'Reinvention AI',
  mode: 'light',
  colors: {
    // Brand colors — reference tokens (no hardcoded #46afb8 / #9fdce1)
    primary: 'var(--color-brand-teal)',
    primaryHover: 'var(--color-brand-teal-hover)',
    primaryLight: 'var(--color-brand-teal-light)',
    secondary: 'var(--color-gradient-end)',
    secondaryHover: '#C69433',

    // Gradient colors — signature Reinvention gradient
    gradientStart: 'var(--color-brand-teal)',
    gradientEnd: 'var(--color-gradient-end)',

    // Text colors
    textPrimary: 'var(--color-text-primary)',
    textSecondary: 'var(--color-text-secondary)',
    textTertiary: 'var(--color-text-tertiary)',
    textInverse: 'var(--color-text-inverse)',
    textAccent: 'var(--color-brand-teal)',

    // Background colors
    bgDefault: 'var(--color-bg-default)',
    bgMuted: 'var(--color-bg-muted)',
    bgElevated: 'var(--color-bg-elevated)',
    bgOverlay: 'var(--color-bg-overlay)',

    // Border colors
    borderDefault: 'var(--color-border-default)',
    borderMuted: 'var(--color-border-muted)',
    borderFocus: 'var(--color-brand-teal)',
    borderSpecial: 'var(--color-border-special)',

    // Status colors
    success: 'var(--color-success)',
    successLight: 'var(--color-success-light)',
    successText: 'var(--color-success-text)',
    warning: 'var(--color-warning)',
    warningLight: 'var(--color-warning-light)',
    warningText: 'var(--color-warning-text)',
    danger: 'var(--color-danger)',
    dangerLight: 'var(--color-danger-light)',
    dangerText: 'var(--color-danger-text)',
    info: 'var(--color-info)',
    infoLight: 'var(--color-info-light)',
    infoText: 'var(--color-info-text)',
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
