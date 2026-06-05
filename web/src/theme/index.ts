/**
 * Theme System — themes.ts is the single source of truth for tenant branding.
 */

export type {
  ApiThemeTokens,
  BorderRadiusConfig,
  BrandingStyle,
  BrandPalette,
  BrandSizing,
  ClientBrandingPresetId,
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
export {
  applyBrandingStyle,
  DEFAULT_BRANDING_STYLE,
  isFlatBranding,
  resolveBrandingStyle,
} from './applyBrandingStyle';
export { mergeThemeWithApiTokens } from './mergeTheme';
export type { ClientBrandingApiResponse } from './brandingApiTypes';
export { mapApiBrandingResponse } from './mapApiBrandingResponse';
export {
  fetchClientBrandingTokens,
  getMockClientBrandingResponse,
  MOCK_CLIENT_BRANDING_PARTIAL,
  MOCK_CLIENT_BRANDING_RESPONSE,
  shouldLoadBrandingFromApi,
  shouldUseMockBrandingOnly,
} from '../api/branding-api';
export { resolveInitialTenantId, resolveInitialThemeMode } from './resolveTenant';
export { buildClientBrandingApiResponse, CLIENT_LOGO_COLORS } from './clientBrandingPalette';
export {
  CLIENT_BRANDING_PRESET_LIST,
  CLIENT_BRANDING_PRESETS,
  CLIENT_BRANDING_PRESET_STORAGE_KEY,
  DEFAULT_CLIENT_BRANDING_PRESET_ID,
  getClientBrandingPreset,
  persistClientBrandingPresetId,
  resolveClientBrandingPresetId,
} from './clientBrandingPresets';
export {
  accentureTheme,
  clientTheme,
  defaultTheme,
  getThemeByTenant,
  reinventionTheme,
  themes,
} from './themes';
export { useThemeLogoAlt, useThemeLogoSrc } from './useThemeAssets';

export { ThemeProvider, useTheme } from '../contexts/ThemeProvider';
