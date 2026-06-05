/**
 * Theme System — themes.ts is the single source of truth for tenant branding.
 */

export type {
  ApiThemeTokens,
  BorderRadiusConfig,
  BrandPalette,
  BrandSizing,
  ColorPalette,
  JourneyBadgeColors,
  SpacingConfig,
  TenantId,
  ThemeAssets,
  ThemeConfig,
  ThemeContextValue,
  ThemeMode,
  TypographyConfig,
} from './types';

export {
  applyThemeToDocument,
  buildThemeCssVariables,
  resolveThemeColors,
} from './applyThemeToDocument';
export { mergeThemeWithApiTokens } from './mergeTheme';
export { resolveInitialTenantId, resolveInitialThemeMode } from './resolveTenant';
export {
  accentureTheme,
  defaultTheme,
  getThemeByTenant,
  reinventionTheme,
  themes,
} from './themes';
export { useThemeLogoAlt, useThemeLogoSrc } from './useThemeAssets';

export { ThemeProvider, useTheme } from '../contexts/ThemeProvider';
