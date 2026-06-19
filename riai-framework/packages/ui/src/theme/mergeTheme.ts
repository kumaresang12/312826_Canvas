import type { ApiThemeTokens, ThemeConfig, TypographyConfig } from './types';

/**
 * Deep-merge API typography over base (only defined keys override).
 * Ported from web/src/theme/mergeTheme.ts (the real RIAI shell).
 */
function mergeTypography(
  base: Partial<TypographyConfig> | undefined,
  api: Partial<TypographyConfig> | undefined,
): Partial<TypographyConfig> | undefined {
  if (!api) return base;
  if (!base) return api;

  return {
    fontFamily:
      api.fontFamily != null ? { ...base.fontFamily, ...api.fontFamily } : base.fontFamily,
    fontSize: api.fontSize != null ? { ...base.fontSize, ...api.fontSize } : base.fontSize,
    lineHeight:
      api.lineHeight != null ? { ...base.lineHeight, ...api.lineHeight } : base.lineHeight,
    fontWeight:
      api.fontWeight != null ? { ...base.fontWeight, ...api.fontWeight } : base.fontWeight,
  };
}

/**
 * Merges API theme tokens over a base theme. Only keys present in `apiTokens`
 * override; everything else stays from the base theme so typography, radius,
 * spacing, etc. always have defaults when the API omits them.
 *
 * @param baseTheme - Full theme (e.g. from getThemeByTenant)
 * @param apiTokens - Partial tokens from API; null/undefined = use base only
 * @returns Complete ThemeConfig with defaults for any missing API values
 */
export function mergeThemeWithApiTokens(
  baseTheme: ThemeConfig,
  apiTokens: ApiThemeTokens | null | undefined,
): ThemeConfig {
  if (!apiTokens || typeof apiTokens !== 'object') {
    return { ...baseTheme };
  }

  const merged: ThemeConfig = {
    ...baseTheme,
    colors:
      apiTokens.colors != null && Object.keys(apiTokens.colors).length > 0
        ? { ...baseTheme.colors, ...apiTokens.colors }
        : baseTheme.colors,
    typography: mergeTypography(baseTheme.typography, apiTokens.typography),
    spacing:
      apiTokens.spacing != null && Object.keys(apiTokens.spacing).length > 0
        ? { ...baseTheme.spacing, ...apiTokens.spacing }
        : baseTheme.spacing,
    borderRadius:
      apiTokens.borderRadius != null && Object.keys(apiTokens.borderRadius).length > 0
        ? { ...baseTheme.borderRadius, ...apiTokens.borderRadius }
        : baseTheme.borderRadius,
    customCSS: apiTokens.customCSS ?? baseTheme.customCSS,
  };

  return merged;
}
