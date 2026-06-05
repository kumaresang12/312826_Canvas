import { applyBrandingStyle, resolveBrandingStyle } from './applyBrandingStyle';
import type { ColorPalette, ThemeConfig, ThemeMode } from './types';

const toKebabCase = (str: string) =>
  str
    .replace(/([a-z0-9]|(?=[A-Z]))([A-Z])/g, '$1-$2')
    .replace(/^-/, '')
    .toLowerCase();

function flatToCssVars(
  obj: Record<string, string | number | undefined> | undefined,
  prefix: string,
  options?: { keyToKebab?: boolean; skipEmpty?: boolean },
): Record<string, string> {
  const out: Record<string, string> = {};
  if (!obj || Object.keys(obj).length === 0) return out;
  const useKebab = options?.keyToKebab !== false;
  const skipEmpty = options?.skipEmpty === true;
  for (const [key, value] of Object.entries(obj)) {
    if (skipEmpty && (value == null || value === '')) continue;
    const name = prefix + (useKebab ? toKebabCase(key) : key);
    out[name] = String(value);
  }
  return out;
}

/** Resolve effective semantic colors for the active mode. */
export function resolveThemeColors(
  theme: ThemeConfig,
  mode: ThemeMode = theme.mode,
): ColorPalette {
  if (mode === 'dark' && theme.darkColors) {
    return { ...theme.colors, ...theme.darkColors };
  }
  return theme.colors;
}

/**
 * Build every branding CSS variable from a ThemeConfig.
 * themes.ts is the only place that defines literal color values.
 */
export function buildThemeCssVariables(
  theme: ThemeConfig,
  mode: ThemeMode = theme.mode,
): Record<string, string> {
  const { brand, journeyBadges, brandSizing } = theme;
  const colors = resolveThemeColors(theme, mode);
  const vars: Record<string, string> = {};

  // Brand primitives
  vars['--color-white'] = brand.white;
  vars['--color-black'] = brand.black;
  vars['--color-brand-teal'] = brand.teal;
  vars['--color-brand-teal-hover'] = brand.tealHover;
  vars['--color-brand-teal-light'] = brand.tealLight;
  vars['--color-brand-teal-pale'] = brand.tealPale;
  vars['--color-brand-gold'] = brand.gold;
  vars['--color-brand-gold-dark'] = brand.goldDark;
  vars['--color-brand-gold-light'] = brand.goldLight;
  vars['--color-brand-gold-pale'] = brand.goldPale;
  vars['--color-gradient-end'] = brand.gradientEnd;
  vars['--color-reinvent-gradient-start'] = brand.teal;
  vars['--color-reinvent-gradient-end'] = brand.gradientEnd;

  // Semantic palette from theme.colors
  Object.assign(vars, flatToCssVars(colors as unknown as Record<string, string>, '--color-'));

  // Aliases used across SCSS (must not duplicate hex in tokens.scss)
  vars['--color-accent-teal'] = brand.teal;
  vars['--color-accent-teal-light'] = brand.tealLight;
  vars['--color-accent-teal-pale'] = brand.tealPale;
  vars['--color-accent-gold'] = brand.gold;
  vars['--color-accent-gold-dark'] = brand.goldDark;
  vars['--color-accent-gold-light'] = brand.goldLight;
  vars['--color-accent-gold-pale'] = brand.goldPale;
  vars['--color-gradient-start'] = colors.gradientStart;
  vars['--color-chat-user-message-text'] = colors.textPrimary;
  vars['--color-text-caption'] = colors.textSecondary;
  vars['--color-bg-canvas'] = colors.bgDefault;
  vars['--color-canvas-header-bg'] = colors.bgDefault;
  vars['--color-canvas-tab-inactive-bg'] = colors.bgDefault;
  vars['--color-canvas-tab-active-bg'] = colors.bgWhite ?? brand.white;
  vars['--color-canvas-tab-hover-bg'] = colors.bgDefault;
  vars['--color-avatar-bg'] = colors.bgMuted;
  vars['--color-border-focus'] = colors.borderFocus;

  vars['--gradient'] = `linear-gradient(to right, ${colors.gradientStart}, ${colors.gradientEnd})`;
  vars['--gradient-reinvent'] = `linear-gradient(to right, ${brand.teal}, ${brand.gradientEnd})`;
  vars['--gradient-chat-send'] = `linear-gradient(135deg, ${brand.teal}, ${brand.gold})`;

  // Journey badges
  vars['--color-journey-badge-completed'] = journeyBadges.completed;
  vars['--color-journey-badge-in-progress'] = journeyBadges.inProgress;
  vars['--color-journey-badge-draft'] = journeyBadges.draft;
  vars['--color-journey-badge-defined'] = journeyBadges.defined;
  vars['--color-journey-badge-under-review'] = journeyBadges.defined;
  vars['--color-journey-badge-ready'] = journeyBadges.ready;
  vars['--color-journey-badge-failed'] = journeyBadges.failed;

  // Typography
  const t = theme.typography;
  if (t) {
    if (t.fontFamily?.primary) vars['--font-family-primary'] = t.fontFamily.primary;
    if (t.fontFamily?.secondary) vars['--font-family-secondary'] = t.fontFamily.secondary;
    if (t.fontFamily?.monospace) vars['--font-family-monospace'] = t.fontFamily.monospace;
    Object.assign(vars, flatToCssVars(t.fontSize as Record<string, string>, '--font-size-'));
    Object.assign(vars, flatToCssVars(t.lineHeight as Record<string, string>, '--font-line-height-'));
    Object.assign(
      vars,
      flatToCssVars(t.fontWeight as Record<string, string>, '--font-weight-', { skipEmpty: true }),
    );
  }

  // Spacing & radius
  Object.assign(
    vars,
    flatToCssVars(theme.spacing as Record<string, string> | undefined, '--spacing-'),
  );
  Object.assign(
    vars,
    flatToCssVars(theme.borderRadius as Record<string, string> | undefined, '--radius-', {
      keyToKebab: true,
      skipEmpty: true,
    }),
  );

  // Brand sizing
  if (brandSizing?.headerLogoHeight) {
    vars['--size-header-logo'] = brandSizing.headerLogoHeight;
  }
  if (brandSizing?.loginLogoHeight) {
    vars['--login-brand-logo-height'] = brandSizing.loginLogoHeight;
  }

  // Semantic aliases for tokens used in migrated SCSS
  vars['--color-error'] = colors.danger;
  vars['--color-bg-primary'] = colors.bgWhite ?? colors.bgDefault;
  vars['--color-accent-teal-dark'] = brand.tealHover;

  if (theme.cssVariables) {
    Object.assign(vars, theme.cssVariables);
  }
  if (mode === 'dark' && theme.darkCssVariables) {
    Object.assign(vars, theme.darkCssVariables);
  }

  applyBrandingStyle(vars, theme);

  return vars;
}

export type ApplyThemeOptions = {
  mode?: ThemeMode;
  /** When false, skips transition overlay (use for pre-React bootstrap). */
  withModeClass?: boolean;
};

/**
 * Apply a ThemeConfig to the document root. Safe to call before React mounts.
 */
export function applyThemeToDocument(
  theme: ThemeConfig,
  options: ApplyThemeOptions = {},
): void {
  if (typeof document === 'undefined') return;

  const mode = options.mode ?? theme.mode;
  const themeForMode: ThemeConfig = { ...theme, mode };
  const root = document.documentElement;
  const vars = buildThemeCssVariables(themeForMode, mode);

  Object.entries(vars).forEach(([name, value]) => {
    root.style.setProperty(name, value);
  });

  if (options.withModeClass !== false) {
    root.classList.remove('light', 'dark');
    root.classList.add(mode);
  }

  const brandingStyle = resolveBrandingStyle(theme);
  root.dataset.brandingStyle = brandingStyle;
  root.classList.remove('branding-gradient', 'branding-flat');
  root.classList.add(brandingStyle === 'flat' ? 'branding-flat' : 'branding-gradient');

  if (theme.customCSS) {
    let styleElement = document.getElementById('custom-theme-styles');
    if (!styleElement) {
      styleElement = document.createElement('style');
      styleElement.id = 'custom-theme-styles';
      document.head.appendChild(styleElement);
    }
    styleElement.textContent = theme.customCSS;
  } else {
    const existing = document.getElementById('custom-theme-styles');
    if (existing?.parentNode) {
      existing.parentNode.removeChild(existing);
    }
  }
}
