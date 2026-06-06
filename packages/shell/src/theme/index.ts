/**
 * Theme System Exports
 *
 * Central export point for the tenant-based theming system
 */

// Types
export type {
  ApiThemeTokens,
  BorderRadiusConfig,
  ColorPalette,
  SpacingConfig,
  TenantId,
  ThemeConfig,
  ThemeContextValue,
  ThemeMode,
  TypographyConfig,
} from './types';

// Merge utility for API tokens + default theme
export { mergeThemeWithApiTokens } from './mergeTheme';

// Theme definitions
export { accentureTheme, defaultTheme, getThemeByTenant, reinventionTheme, themes } from './themes';

// Theme provider and hook
export { ThemeProvider, useTheme } from '../contexts/ThemeProvider';
