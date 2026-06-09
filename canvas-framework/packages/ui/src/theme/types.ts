/**
 * Theme System Type Definitions
 *
 * Defines the structure for the tenant-based theming system.
 * Ported from web/src/theme/types.ts (the real RIAI shell).
 */

export type ThemeMode = 'light' | 'dark';
export type TenantId = 'default' | 'reinvention' | 'accenture' | string;

/**
 * Color palette structure for a theme
 */
export interface ColorPalette {
  // Brand colors
  primary: string;
  primaryHover: string;
  primaryLight: string;
  secondary: string;
  secondaryHover: string;

  // Gradient colors
  gradientStart: string;
  gradientEnd: string;

  // Text colors
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  textInverse: string;
  textAccent: string;
  textDefault?: string;
  textMuted?: string;

  // Background colors
  bgDefault: string;
  bgMuted: string;
  bgSubtle?: string;
  bgElevated: string;
  bgWhite?: string;
  bgOverlay: string;

  // Border colors
  borderDefault: string;
  borderMuted: string;
  borderFocus: string;
  borderSpecial: string;

  // Status colors
  success: string;
  successLight: string;
  successText: string;
  warning: string;
  warningLight: string;
  warningText: string;
  danger: string;
  dangerLight: string;
  dangerText: string;
  info: string;
  infoLight: string;
  infoText: string;
}

/**
 * Typography configuration (all theme-overridable for branding)
 */
export interface TypographyConfig {
  fontFamily: {
    primary: string;
    secondary?: string;
    monospace?: string;
  };
  fontSize: {
    hero: string;
    h1: string;
    h2: string;
    h3: string;
    subheading: string;
    bodyLg: string;
    bodyMd: string;
    bodySm: string;
    caption: string;
    helper: string;
  };
  /** Optional line heights keyed by same keys as fontSize (e.g. h1, bodyLg) */
  lineHeight?: Partial<{
    hero: string;
    h1: string;
    h2: string;
    h3: string;
    subheading: string;
    bodyLg: string;
    bodyMd: string;
    bodySm: string;
    caption: string;
    helper: string;
  }>;
  /** Optional font weights keyed by same keys as fontSize (e.g. h1, bodyLg). Values as CSS font-weight: number or string. */
  fontWeight?: Partial<{
    hero: string | number;
    h1: string | number;
    h2: string | number;
    h3: string | number;
    subheading: string | number;
    bodyLg: string | number;
    bodyMd: string | number;
    bodySm: string | number;
    caption: string | number;
    helper: string | number;
  }>;
}

/**
 * Spacing configuration
 */
export interface SpacingConfig {
  xs: string;
  sm: string;
  md: string;
  lg: string;
  xl: string;
  xxl: string;
  '3xl'?: string;
  default: string;
  large: string;
  xlarge: string;
}

/**
 * Border radius tokens (align with the RIAI token set in styles.css)
 */
export interface BorderRadiusConfig {
  sm?: string;
  md?: string;
  lg?: string;
  xl?: string;
  '2xl'?: string;
  '3xl'?: string;
  full?: string;
  glassSm?: string;
  glassMd?: string;
  glassLg?: string;
}

/**
 * Complete theme configuration
 */
export interface ThemeConfig {
  id: TenantId;
  name: string;
  mode: ThemeMode;
  colors: ColorPalette;
  darkColors?: Partial<ColorPalette>;
  typography?: Partial<TypographyConfig>;
  spacing?: Partial<SpacingConfig>;
  borderRadius?: BorderRadiusConfig;
  customCSS?: string;
}

/**
 * Partial theme tokens from API. Only provided keys override defaults; missing
 * keys fall back to the base theme (tenant default or styles.css).
 * Use with mergeThemeWithApiTokens() so typography, radius, spacing, etc.
 * always have values (default when not from API).
 */
export interface ApiThemeTokens {
  colors?: Partial<ColorPalette>;
  typography?: Partial<TypographyConfig>;
  spacing?: Partial<SpacingConfig>;
  borderRadius?: Partial<BorderRadiusConfig>;
  customCSS?: string;
}

/**
 * Theme context value (RIAI shape)
 */
export interface ThemeContextValue {
  currentTheme: ThemeConfig;
  tenantId: TenantId;
  mode: ThemeMode;
  setTheme: (tenantId: TenantId) => void;
  setMode: (mode: ThemeMode) => void;
  applyTheme: (theme: ThemeConfig) => void;
}
