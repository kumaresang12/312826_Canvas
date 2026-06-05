import type { ClientBrandingApiResponse } from './brandingApiTypes';
import type { ApiThemeTokens, BrandPalette, BrandingStyle, ThemeAssets } from './types';

function pick<T extends Record<string, unknown>>(
  source: Record<string, unknown> | undefined,
  ...keys: string[]
): string | undefined {
  if (!source) return undefined;
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'string' && value.trim() !== '') {
      return value;
    }
  }
  return undefined;
}

function mapBrandBlock(
  raw: ClientBrandingApiResponse['brand'],
): Partial<BrandPalette> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;

  const brand: Partial<BrandPalette> = {};
  const r = raw as Record<string, unknown>;

  const teal = pick(r, 'teal', 'primary');
  const tealHover = pick(r, 'teal_hover', 'tealHover', 'primary_hover', 'primaryHover');
  const tealLight = pick(r, 'teal_light', 'tealLight');
  const tealPale = pick(r, 'teal_pale', 'tealPale');
  const gold = pick(r, 'gold', 'secondary');
  const goldDark = pick(r, 'gold_dark', 'goldDark');
  const goldLight = pick(r, 'gold_light', 'goldLight');
  const goldPale = pick(r, 'gold_pale', 'goldPale');
  const gradientEnd = pick(r, 'gradient_end', 'gradientEnd', 'secondary');
  const white = pick(r, 'white');
  const black = pick(r, 'black');

  if (teal) brand.teal = teal;
  if (tealHover) brand.tealHover = tealHover;
  if (tealLight) brand.tealLight = tealLight;
  if (tealPale) brand.tealPale = tealPale;
  if (gold) brand.gold = gold;
  if (goldDark) brand.goldDark = goldDark;
  if (goldLight) brand.goldLight = goldLight;
  if (goldPale) brand.goldPale = goldPale;
  if (gradientEnd) brand.gradientEnd = gradientEnd;
  if (white) brand.white = white;
  if (black) brand.black = black;

  return Object.keys(brand).length > 0 ? brand : undefined;
}

function snakeToCamel(key: string): string {
  return key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
}

/** Map API color keys (snake_case or camelCase) onto ThemeConfig color field names. */
function mapColorBlock(
  raw: Partial<Record<string, string>> | undefined,
): ApiThemeTokens['colors'] | undefined {
  if (!raw || typeof raw !== 'object') return undefined;

  const colors: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value !== 'string' || value.trim() === '') continue;
    colors[snakeToCamel(key)] = value;
  }

  return Object.keys(colors).length > 0 ? colors : undefined;
}

function mapAssetsBlock(
  raw: ClientBrandingApiResponse['assets'],
): Partial<ThemeAssets> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;

  const r = raw as Record<string, unknown>;
  const assets: Partial<ThemeAssets> = {};

  const logoLight = pick(r, 'logo_light', 'logoLight');
  const logoDark = pick(r, 'logo_dark', 'logoDark');
  const logoAlt = pick(r, 'logo_alt', 'logoAlt');

  if (logoLight) assets.logoLight = logoLight;
  if (logoDark) assets.logoDark = logoDark;
  if (logoAlt) assets.logoAlt = logoAlt;

  return Object.keys(assets).length > 0 ? assets : undefined;
}

function mapBadgeBlock(
  raw: Partial<Record<string, string>> | undefined,
): ApiThemeTokens['journeyBadges'] | undefined {
  if (!raw || typeof raw !== 'object') return undefined;

  const badges: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value !== 'string' || value.trim() === '') continue;
    badges[snakeToCamel(key)] = value;
  }

  return Object.keys(badges).length > 0 ? badges : undefined;
}

/**
 * Convert a branding API payload into partial theme tokens merged over themes.ts base.
 */
export function mapApiBrandingResponse(
  response: ClientBrandingApiResponse | null | undefined,
): ApiThemeTokens | null {
  if (!response || typeof response !== 'object') {
    return null;
  }

  const brandingStyle = (response.branding_style ??
    response.brandingStyle) as BrandingStyle | undefined;

  const brand = mapBrandBlock(response.brand);
  const colors = mapColorBlock(response.colors);
  const darkColors = mapColorBlock(response.dark_colors ?? response.darkColors);
  const assets = mapAssetsBlock(response.assets);
  const journeyBadges = mapBadgeBlock(
    response.journey_badges ?? response.journeyBadges,
  );
  const cssVariables = response.css_variables ?? response.cssVariables;
  const darkCssVariables = response.dark_css_variables ?? response.darkCssVariables;

  const tokens: ApiThemeTokens = {};

  if (brandingStyle === 'flat' || brandingStyle === 'gradient') {
    tokens.brandingStyle = brandingStyle;
  }
  if (brand) tokens.brand = brand;
  if (colors) tokens.colors = colors;
  if (darkColors) tokens.darkColors = darkColors;
  if (assets) tokens.assets = assets;
  if (journeyBadges) tokens.journeyBadges = journeyBadges;
  if (cssVariables && Object.keys(cssVariables).length > 0) {
    tokens.cssVariables = cssVariables;
  }
  if (darkCssVariables && Object.keys(darkCssVariables).length > 0) {
    tokens.darkCssVariables = darkCssVariables;
  }

  return Object.keys(tokens).length > 0 ? tokens : null;
}
