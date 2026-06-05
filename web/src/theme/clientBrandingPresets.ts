import type { ClientBrandingApiResponse } from './brandingApiTypes';
import type { ClientBrandingPresetId } from './types';

/** Known client white-label palette presets (extensible via registry). */
export type { ClientBrandingPresetId };

export const DEFAULT_CLIENT_BRANDING_PRESET_ID: ClientBrandingPresetId = 'organic-sage';

export const CLIENT_BRANDING_PRESET_STORAGE_KEY = 'app-client-branding-preset';

export interface ClientBrandingPresetSwatches {
  /** Primary brand / header / CTA */
  primary: string;
  primaryHover: string;
  primaryLight: string;
  secondary: string;
  secondaryHover: string;
  /** Main page background (faded cream) */
  cream: string;
  /** Elevated surfaces / active doc tab */
  sand: string;
  /** Muted panels / tab bar fallback */
  muted: string;
  accent: string;
}

export interface ClientBrandingPresetDefinition {
  id: ClientBrandingPresetId;
  label: string;
  description: string;
  swatches: ClientBrandingPresetSwatches;
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  danger: string;
  warning: string;
  logoAlt: string;
}

const ORGANIC_SAGE: ClientBrandingPresetDefinition = {
  id: 'organic-sage',
  label: 'Organic Sage',
  description: 'Sage green primary on cream',
  swatches: {
    primary: '#9AB17A',
    primaryHover: '#849A66',
    primaryLight: '#C3CC9B',
    secondary: '#C99430',
    secondaryHover: '#B58528',
    cream: '#FFFBF5',
    sand: '#E4DFB5',
    muted: '#C3CC9B',
    accent: '#6E8254',
  },
  textPrimary: '#3A4230',
  textSecondary: '#5C6648',
  textTertiary: '#7A8568',
  danger: '#B85C4A',
  warning: '#C99430',
  logoAlt: 'Client',
};

/** Second option — taupe / sandy / cream / sage from reference palette. */
const EARTH_TONES: ClientBrandingPresetDefinition = {
  id: 'earth-tones',
  label: 'Earth Tones',
  description: 'Taupe primary on warm cream',
  swatches: {
    primary: '#A98B76',
    primaryHover: '#917561',
    primaryLight: '#BFA28C',
    secondary: '#BABF94',
    secondaryHover: '#A3A880',
    cream: '#F3E4C9',
    sand: '#BFA28C',
    muted: '#BABF94',
    accent: '#8A7260',
  },
  textPrimary: '#4A3F35',
  textSecondary: '#6B5E52',
  textTertiary: '#8A7B6E',
  danger: '#B85C4A',
  warning: '#C99430',
  logoAlt: 'Client',
};

export const CLIENT_BRANDING_PRESETS: Record<
  ClientBrandingPresetId,
  ClientBrandingPresetDefinition
> = {
  'organic-sage': ORGANIC_SAGE,
  'earth-tones': EARTH_TONES,
};

export const CLIENT_BRANDING_PRESET_LIST = Object.values(CLIENT_BRANDING_PRESETS);

/** @deprecated Use preset swatches — kept for existing imports. */
export const CLIENT_LOGO_COLORS = {
  sage: ORGANIC_SAGE.swatches.primary,
  olive: ORGANIC_SAGE.swatches.muted,
  sand: ORGANIC_SAGE.swatches.sand,
  peach: '#FBE8CE',
  cream: ORGANIC_SAGE.swatches.cream,
} as const;

function isClientBrandingPresetId(value: string): value is ClientBrandingPresetId {
  return value in CLIENT_BRANDING_PRESETS;
}

/** Resolve preset from localStorage → env → default. */
export function resolveClientBrandingPresetId(
  override?: string | null,
): ClientBrandingPresetId {
  const candidate = override?.trim();
  if (candidate && isClientBrandingPresetId(candidate)) {
    return candidate;
  }

  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem(CLIENT_BRANDING_PRESET_STORAGE_KEY);
      if (stored && isClientBrandingPresetId(stored)) {
        return stored;
      }
    } catch {
      // ignore
    }
  }

  const fromEnv = import.meta.env.VITE_CLIENT_BRANDING_PRESET as string | undefined;
  if (fromEnv && isClientBrandingPresetId(fromEnv)) {
    return fromEnv;
  }

  return DEFAULT_CLIENT_BRANDING_PRESET_ID;
}

export function persistClientBrandingPresetId(presetId: ClientBrandingPresetId): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(CLIENT_BRANDING_PRESET_STORAGE_KEY, presetId);
  } catch {
    // ignore
  }
}

export function getClientBrandingPreset(
  presetId: ClientBrandingPresetId = DEFAULT_CLIENT_BRANDING_PRESET_ID,
): ClientBrandingPresetDefinition {
  return CLIENT_BRANDING_PRESETS[presetId] ?? CLIENT_BRANDING_PRESETS[DEFAULT_CLIENT_BRANDING_PRESET_ID];
}

/** Build a full mock/API branding payload for a client preset. */
export function buildClientBrandingApiResponse(
  presetId: ClientBrandingPresetId = DEFAULT_CLIENT_BRANDING_PRESET_ID,
): ClientBrandingApiResponse {
  const preset = getClientBrandingPreset(presetId);
  const {
    primary,
    primaryHover,
    primaryLight,
    secondary,
    secondaryHover,
    cream,
    sand,
    muted,
    accent,
  } = preset.swatches;
  const { textPrimary, textSecondary, textTertiary, danger, warning } = preset;

  return {
    branding_style: 'flat',
    branding_preset_id: preset.id,
    brand: {
      teal: primary,
      teal_hover: primaryHover,
      teal_light: primaryLight,
      teal_pale: sand,
      gold: secondary,
      gold_dark: secondaryHover,
      gold_light: cream,
      gold_pale: cream,
      gradient_end: secondary,
      white: '#FFFFFF',
      black: '#1E2218',
    },
    colors: {
      primary,
      primary_hover: primaryHover,
      primary_light: primaryLight,
      secondary,
      secondary_hover: secondaryHover,
      gradient_start: primary,
      gradient_end: secondary,
      text_primary: textPrimary,
      text_secondary: textSecondary,
      text_tertiary: textTertiary,
      text_inverse: '#FFFFFF',
      text_accent: accent,
      text_default: textPrimary,
      text_muted: textSecondary,
      bg_default: cream,
      bg_muted: muted,
      bg_subtle: sand,
      bg_elevated: cream,
      bg_white: cream,
      bg_hover: sand,
      bg_hover_light: cream,
      bg_accordion: sand,
      bg_panel: sand,
      bg_overlay: 'rgba(58, 66, 48, 0.5)',
      border_default: primaryLight,
      border_light: sand,
      border_muted: muted,
      border_focus: primary,
      border_special: muted,
      icon_default: textSecondary,
      icon_primary: textPrimary,
      success: accent,
      danger,
      warning,
      info: primary,
    },
    dark_colors: {
      text_primary: cream,
      text_secondary: sand,
      text_default: cream,
      text_muted: muted,
      text_accent: primaryLight,
      bg_default: '#2A3224',
      bg_muted: '#353F2C',
      bg_subtle: '#3F4A34',
      bg_white: '#2A3224',
      bg_elevated: '#353F2C',
      border_default: primary,
      border_focus: primaryLight,
    },
    assets: {
      logo_light: 'risingwave-icon.svg',
      logo_dark: 'risingwave-icon.svg',
      logo_alt: preset.logoAlt,
    },
    journey_badges: {
      completed: accent,
      in_progress: warning,
      draft: textTertiary,
      defined: primary,
      ready: primaryLight,
      failed: danger,
    },
    css_variables: {
      '--login-bg-base': cream,
      '--login-bg-end': sand,
      '--login-input-border': primaryLight,
      '--color-bg-notification-panel': cream,
      '--color-bg-panel': sand,
      '--color-bg-accordion': sand,
      '--color-canvas-tab-active-bg': sand,
      '--color-chat-composer-bg': cream,
      '--color-chat-composer-border': primaryLight,
      '--color-agent-surface': sand,
      '--color-accent-indigo': primary,
    },
  };
}
