import type { ApiThemeTokens, ThemeConfig, TypographyConfig } from './types';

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
 * Merges API theme tokens over a base theme from themes.ts.
 */
export function mergeThemeWithApiTokens(
  baseTheme: ThemeConfig,
  apiTokens: ApiThemeTokens | null | undefined,
): ThemeConfig {
  if (!apiTokens || typeof apiTokens !== 'object') {
    return { ...baseTheme };
  }

  return {
    ...baseTheme,
    brandingStyle: apiTokens.brandingStyle ?? baseTheme.brandingStyle,
    brand:
      apiTokens.brand != null && Object.keys(apiTokens.brand).length > 0
        ? { ...baseTheme.brand, ...apiTokens.brand }
        : baseTheme.brand,
    assets:
      apiTokens.assets != null && Object.keys(apiTokens.assets).length > 0
        ? { ...baseTheme.assets, ...apiTokens.assets }
        : baseTheme.assets,
    journeyBadges:
      apiTokens.journeyBadges != null && Object.keys(apiTokens.journeyBadges).length > 0
        ? { ...baseTheme.journeyBadges, ...apiTokens.journeyBadges }
        : baseTheme.journeyBadges,
    brandSizing:
      apiTokens.brandSizing != null && Object.keys(apiTokens.brandSizing).length > 0
        ? { ...baseTheme.brandSizing, ...apiTokens.brandSizing }
        : baseTheme.brandSizing,
    colors:
      apiTokens.colors != null && Object.keys(apiTokens.colors).length > 0
        ? { ...baseTheme.colors, ...apiTokens.colors }
        : baseTheme.colors,
    darkColors:
      apiTokens.darkColors != null && Object.keys(apiTokens.darkColors).length > 0
        ? { ...baseTheme.darkColors, ...apiTokens.darkColors }
        : baseTheme.darkColors,
    typography: mergeTypography(baseTheme.typography, apiTokens.typography),
    spacing:
      apiTokens.spacing != null && Object.keys(apiTokens.spacing).length > 0
        ? { ...baseTheme.spacing, ...apiTokens.spacing }
        : baseTheme.spacing,
    borderRadius:
      apiTokens.borderRadius != null && Object.keys(apiTokens.borderRadius).length > 0
        ? { ...baseTheme.borderRadius, ...apiTokens.borderRadius }
        : baseTheme.borderRadius,
    cssVariables:
      apiTokens.cssVariables != null && Object.keys(apiTokens.cssVariables).length > 0
        ? { ...baseTheme.cssVariables, ...apiTokens.cssVariables }
        : baseTheme.cssVariables,
    darkCssVariables:
      apiTokens.darkCssVariables != null && Object.keys(apiTokens.darkCssVariables).length > 0
        ? { ...baseTheme.darkCssVariables, ...apiTokens.darkCssVariables }
        : baseTheme.darkCssVariables,
    customCSS: apiTokens.customCSS ?? baseTheme.customCSS,
  };
}
