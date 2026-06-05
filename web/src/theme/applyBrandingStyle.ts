import type { BrandingStyle, ColorPalette, ThemeConfig } from './types';

function resolveColors(theme: ThemeConfig): ColorPalette {
  if (theme.mode === 'dark' && theme.darkColors) {
    return { ...theme.colors, ...theme.darkColors };
  }
  return theme.colors;
}

/** CSS variables replaced with flat solids when brandingStyle is `flat`. */
const FLAT_GRADIENT_KEYS = [
  '--gradient',
  '--gradient-reinvent',
  '--gradient-chat-send',
  '--login-submit-gradient',
  '--login-submit-gradient-hover',
  '--login-card-accent-border-gradient',
  '--login-card-accent-glow-gradient',
  '--gradient-agent-shimmer',
  '--gradient-journey-cta',
  '--login-card-border-gradient',
] as const;

export const DEFAULT_BRANDING_STYLE: BrandingStyle = 'gradient';

export function resolveBrandingStyle(theme: ThemeConfig): BrandingStyle {
  return theme.brandingStyle ?? DEFAULT_BRANDING_STYLE;
}

export function isFlatBranding(style: BrandingStyle): boolean {
  return style === 'flat';
}

/**
 * Gradient (default/accenture/fallback): keep existing linear-gradient CSS vars.
 * Flat (client): replace gradient vars with solid brand colors.
 */
export function applyBrandingStyle(
  vars: Record<string, string>,
  theme: ThemeConfig,
): BrandingStyle {
  const style = resolveBrandingStyle(theme);
  vars['--branding-style'] = style;

  if (style === 'gradient') {
    vars['--branding-surface-border'] = vars['--gradient-reinvent'] ?? theme.brand.teal;
    vars['--branding-input-ring'] =
      vars['--gradient-reinvent'] ??
      `linear-gradient(135deg, ${theme.brand.teal}, ${theme.brand.gold})`;
    vars['--branding-icon-bg'] = vars['--gradient-reinvent'] ?? theme.brand.teal;
    vars['--login-card-border-gradient'] =
      vars['--login-card-accent-border-gradient'] ??
      vars['--gradient-reinvent'] ??
      theme.brand.teal;
    return style;
  }

  const primary = theme.brand.teal;
  const primaryHover = theme.brand.tealHover;

  for (const key of FLAT_GRADIENT_KEYS) {
    if (key === '--login-submit-gradient-hover') {
      vars[key] = primaryHover;
    } else if (key === '--login-card-accent-glow-gradient') {
      vars[key] = 'transparent';
    } else {
      vars[key] = primary;
    }
  }

  vars['--branding-surface-border'] = primary;
  vars['--branding-input-ring'] = primary;
  vars['--branding-icon-bg'] = primary;
  vars['--gradient-agent-panel'] =
    vars['--color-agent-surface'] ?? vars['--color-bg-default'] ?? primary;

  if (vars['--color-bg-glow']) {
    vars['--color-bg-glow'] = vars['--color-bg-default'] ?? vars['--color-bg-canvas'] ?? primary;
  }

  vars['--login-bg-wash-gold'] = 'transparent';
  vars['--login-bg-wash-teal'] = 'transparent';
  vars['--login-bg-wash-gold-transparent'] = 'transparent';
  vars['--login-bg-wash-teal-transparent'] = 'transparent';

  const colors = resolveColors(theme);
  vars['--color-canvas-header-bg'] = vars['--color-primary'] ?? primary;
  vars['--color-canvas-tab-inactive-bg'] = vars['--color-canvas-header-bg'];
  vars['--color-canvas-tab-active-bg'] =
    vars['--color-canvas-tab-active-bg'] ??
    colors.bgPanel ??
    colors.bgSubtle ??
    colors.bgDefault;
  vars['--color-canvas-tab-hover-bg'] =
    vars['--color-primary-hover'] ?? primaryHover ?? colors.bgHover ?? primary;

  return style;
}
