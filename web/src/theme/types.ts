/**
 * Theme System Type Definitions
 *
 * `themes.ts` is the single source of truth for tenant branding.
 * Values are applied to `document.documentElement` as CSS custom properties;
 * SCSS (`tokens.scss`) only declares aliases that reference those variables.
 */

export type ThemeMode = 'light' | 'dark';
export type TenantId = 'default' | 'reinvention' | 'accenture' | 'client' | string;

/**
 * Visual branding presentation.
 * - gradient: existing linear-gradient accents (default, accenture, fallback)
 * - flat: solid colors only (client white-label)
 */
export type BrandingStyle = 'gradient' | 'flat';

/** Named client white-label palette presets (mock API + runtime switcher). */
export type ClientBrandingPresetId = 'organic-sage' | 'earth-tones';

/** Raw brand palette (literal hex / gradients — no var() references). */
export interface BrandPalette {
  teal: string;
  tealHover: string;
  tealLight: string;
  tealPale: string;
  gold: string;
  goldDark: string;
  goldLight: string;
  goldPale: string;
  gradientEnd: string;
  white: string;
  black: string;
}

/** Logo and other brand assets (paths relative to public / images root). */
export interface ThemeAssets {
  logoLight: string;
  logoDark: string;
  logoAlt?: string;
}

/** Journey step badge colors used across flow / section views. */
export interface JourneyBadgeColors {
  completed: string;
  inProgress: string;
  draft: string;
  defined: string;
  ready: string;
  failed: string;
}

/**
 * Semantic color palette (literal values only in themes.ts).
 */
export interface ColorPalette {
  primary: string;
  primaryHover: string;
  primaryLight: string;
  secondary: string;
  secondaryHover: string;

  gradientStart: string;
  gradientEnd: string;

  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  textInverse: string;
  textAccent: string;
  textDefault?: string;
  textMuted?: string;

  bgDefault: string;
  bgMuted: string;
  bgSubtle?: string;
  bgElevated: string;
  bgWhite?: string;
  bgOverlay: string;
  bgHover?: string;
  bgHoverLight?: string;
  bgAccordion?: string;
  bgPanel?: string;
  bgGlow?: string;

  borderDefault: string;
  borderLight?: string;
  borderMuted: string;
  borderFocus: string;
  borderSpecial: string;

  iconDefault?: string;
  iconPrimary?: string;
  sidebarToggleBg?: string;
  sidebarToggleIcon?: string;
  sidebarToggleBorder?: string;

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

/** Login / header branding sizes (applied as CSS vars). */
export interface BrandSizing {
  headerLogoHeight?: string;
  loginLogoHeight?: string;
}

/**
 * Complete theme configuration — single source of truth for a tenant.
 */
export interface ThemeConfig {
  id: TenantId;
  name: string;
  mode: ThemeMode;
  /** Omit or `gradient` for default/accenture; `flat` for client branding */
  brandingStyle?: BrandingStyle;
  brand: BrandPalette;
  assets: ThemeAssets;
  colors: ColorPalette;
  journeyBadges: JourneyBadgeColors;
  brandSizing?: BrandSizing;
  darkColors?: Partial<ColorPalette>;
  typography?: Partial<TypographyConfig>;
  spacing?: Partial<SpacingConfig>;
  borderRadius?: BorderRadiusConfig;
  /** Extra CSS variables (--name → value) for feature-specific tokens. */
  cssVariables?: Record<string, string>;
  /** Overrides applied when mode is dark (merged over cssVariables). */
  darkCssVariables?: Record<string, string>;
  customCSS?: string;
}

export interface ApiThemeTokens {
  brandingStyle?: BrandingStyle;
  brand?: Partial<BrandPalette>;
  assets?: Partial<ThemeAssets>;
  colors?: Partial<ColorPalette>;
  darkColors?: Partial<ColorPalette>;
  journeyBadges?: Partial<JourneyBadgeColors>;
  brandSizing?: Partial<BrandSizing>;
  typography?: Partial<TypographyConfig>;
  spacing?: Partial<SpacingConfig>;
  borderRadius?: Partial<BorderRadiusConfig>;
  cssVariables?: Record<string, string>;
  darkCssVariables?: Record<string, string>;
  customCSS?: string;
}

export interface ThemeContextValue {
  currentTheme: ThemeConfig;
  tenantId: TenantId;
  brandingStyle: BrandingStyle;
  /** Active client palette preset when tenant uses flat/client branding */
  clientBrandingPresetId: ClientBrandingPresetId;
  mode: ThemeMode;
  /** True when API branding tokens were merged over the base theme */
  isBrandingFromApi: boolean;
  setTheme: (tenantId: TenantId) => void;
  setClientBrandingPreset: (presetId: ClientBrandingPresetId) => void;
  setMode: (mode: ThemeMode) => void;
  applyTheme: (theme: ThemeConfig) => void;
  /** Bind branding from API (or clear with null). Used by fetch layer and tests. */
  applyApiBrandingTokens: (tokens: ApiThemeTokens | null) => void;
}
