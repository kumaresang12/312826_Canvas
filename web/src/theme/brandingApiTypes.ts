import type { BrandingStyle } from './types';

/**
 * Expected shape of the client branding API response.
 * Supports snake_case (backend) and camelCase keys; see mapApiBrandingResponse.
 */
export interface ClientBrandingApiResponse {
  branding_style?: BrandingStyle;
  brandingStyle?: BrandingStyle;
  /** Optional preset identifier when API serves a named client palette. */
  branding_preset_id?: string;
  brandingPresetId?: string;

  brand?: Partial<{
    teal: string;
    teal_hover: string;
    tealHover: string;
    teal_light: string;
    tealLight: string;
    teal_pale: string;
    tealPale: string;
    gold: string;
    gold_dark: string;
    goldDark: string;
    gold_light: string;
    goldLight: string;
    gold_pale: string;
    goldPale: string;
    gradient_end: string;
    gradientEnd: string;
    white: string;
    black: string;
  }>;

  colors?: Partial<Record<string, string>>;

  dark_colors?: Partial<Record<string, string>>;
  darkColors?: Partial<Record<string, string>>;

  assets?: Partial<{
    logo_light: string;
    logoLight: string;
    logo_dark: string;
    logoDark: string;
    logo_alt: string;
    logoAlt: string;
  }>;

  journey_badges?: Partial<Record<string, string>>;
  journeyBadges?: Partial<Record<string, string>>;

  css_variables?: Record<string, string>;
  cssVariables?: Record<string, string>;

  dark_css_variables?: Record<string, string>;
  darkCssVariables?: Record<string, string>;
}
