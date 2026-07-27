import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

import { mergeThemeWithApiTokens } from '../theme/mergeTheme';
import { getThemeByTenant } from '../theme/themes';
import type {
  ApiThemeTokens,
  TenantId,
  ThemeConfig,
  ThemeContextValue,
  ThemeMode,
} from '../theme/types';

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

// --- Helpers (pure, testable) ---

// Insert a hyphen between a lowercase/digit and an uppercase letter or before consecutive uppercase letters (camelCase/PascalCase → kebab-case).
const toKebabCase = (str: string) =>
  str
    .replace(/([a-z0-9]|(?=[A-Z]))([A-Z])/g, '$1-$2')
    .replace(/^-/, '')
    .toLowerCase();

/** Flatten a record to CSS custom properties with a prefix; keys become kebab-case. */
function flatToCssVars(
  obj: Record<string, string | number | undefined> | undefined,
  prefix: string,
  options?: { keyToKebab?: boolean; skipEmpty?: boolean }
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

/** Shared token key config; used to generate CSS var names so token structure stays in sync. */
const TYPOGRAPHY_KEYS = [
  'hero',
  'h1',
  'h2',
  'h3',
  'subheading',
  'body-lg',
  'body-md',
  'body-sm',
  'caption',
  'helper',
] as const;
const FONT_FAMILY_KEYS = ['primary', 'secondary', 'monospace'] as const;
const SPACING_KEYS = [
  'xs',
  'sm',
  'md',
  'lg',
  'xl',
  'xxl',
  '3xl',
  'default',
  'large',
  'xlarge',
] as const;
const RADIUS_KEYS = [
  'sm',
  'md',
  'lg',
  'xl',
  '2xl',
  '3xl',
  'full',
  'glass-sm',
  'glass-md',
  'glass-lg',
] as const;

/** CSS var names from tokens.scss; removed when theme omits a category so stylesheet defaults apply. Generated from shared config to avoid drift. */
const DEFAULT_TYPOGRAPHY_VARS = [
  ...FONT_FAMILY_KEYS.map((k) => `--font-family-${k}`),
  ...TYPOGRAPHY_KEYS.flatMap((k) => [
    `--font-size-${k}`,
    `--font-line-height-${k}`,
    `--font-weight-${k}`,
  ]),
] as unknown as readonly string[];
const DEFAULT_SPACING_VARS = SPACING_KEYS.map(
  (k) => `--spacing-${k}`
) as unknown as readonly string[];
const DEFAULT_RADIUS_VARS = RADIUS_KEYS.map((k) => `--radius-${k}`) as unknown as readonly string[];

// --- Token categories: extract theme → CSS var map; defaultVars = vars to remove when theme omits category ---

type CssVarMap = Record<string, string>;
type TokenExtractor = (theme: ThemeConfig) => CssVarMap;

const TOKEN_CATEGORIES: ReadonlyArray<{ extract: TokenExtractor; defaultVars: readonly string[] }> =
  [
    {
      defaultVars: [],
      extract: (theme) =>
        flatToCssVars(theme.colors as unknown as Record<string, string>, '--color-'),
    },
    {
      defaultVars: DEFAULT_TYPOGRAPHY_VARS,
      extract: (theme) => {
        const t = theme.typography;
        if (!t) return {};
        return {
          ...(t.fontFamily?.primary && { '--font-family-primary': t.fontFamily.primary }),
          ...(t.fontFamily?.secondary && { '--font-family-secondary': t.fontFamily.secondary }),
          ...(t.fontFamily?.monospace && { '--font-family-monospace': t.fontFamily.monospace }),
          ...flatToCssVars(t.fontSize as Record<string, string>, '--font-size-'),
          ...flatToCssVars(t.lineHeight as Record<string, string>, '--font-line-height-'),
          ...flatToCssVars(t.fontWeight, '--font-weight-', { skipEmpty: true }),
        };
      },
    },
    {
      defaultVars: DEFAULT_SPACING_VARS,
      extract: (theme) => flatToCssVars(theme.spacing as Record<string, string>, '--spacing-'),
    },
    {
      defaultVars: DEFAULT_RADIUS_VARS,
      extract: (theme) =>
        flatToCssVars(theme.borderRadius as Record<string, string>, '--radius-', {
          keyToKebab: true,
          skipEmpty: true,
        }),
    },
  ];

/**
 * Pure: compute which CSS vars to set and which to remove for a theme.
 * Used so apply step only does DOM updates; this is easy to unit test.
 * When in dark mode, merge darkColors into colors so they override for dark mode only.
 */
function themeToCssVars(theme: ThemeConfig): { set: CssVarMap; remove: string[] } {
  const set: CssVarMap = {};
  const remove: string[] = [];

  // Merge dark colors into colors when in dark mode
  const themeWithDarkColors =
    theme.mode === 'dark' && theme.darkColors
      ? { ...theme, colors: { ...theme.colors, ...theme.darkColors } }
      : theme;

  for (const { extract, defaultVars } of TOKEN_CATEGORIES) {
    const vars = extract(themeWithDarkColors);
    if (Object.keys(vars).length > 0) {
      Object.assign(set, vars);
    } else {
      remove.push(...defaultVars);
    }
  }
  return { set, remove };
}

interface ThemeProviderProps {
  children: React.ReactNode;
  initialTenant?: TenantId;
  initialMode?: ThemeMode;
}

/**
 * ThemeProvider Component
 *
 * Manages tenant-based theming by applying CSS custom properties to the document root.
 * Supports dynamic theme switching and localStorage persistence.
 *
 * Usage:
 * ```tsx
 * <ThemeProvider initialTenant="reinvention">
 *   <App />
 * </ThemeProvider>
 * ```
 */
export const ThemeProvider: React.FC<ThemeProviderProps> = ({
  children,
  initialTenant = 'default',
  initialMode = 'light',
}) => {
  const [tenantId, setTenantId] = useState<TenantId>(() => {
    // Try to restore from localStorage
    if (typeof window !== 'undefined') {
      return (localStorage.getItem('app-tenant-id') as TenantId) || initialTenant;
    }
    return initialTenant;
  });

  const [mode, setMode] = useState<ThemeMode>(() => {
    // Try to restore from localStorage
    if (typeof window !== 'undefined') {
      return (localStorage.getItem('app-theme-mode') as ThemeMode) || initialMode;
    }
    return initialMode;
  });

  const [currentTheme, setCurrentTheme] = useState<ThemeConfig>(() => getThemeByTenant(tenantId));
  const themeTransitionTimeoutRef = useRef<number | null>(null);
  const themeTransitionOverlayRef = useRef<HTMLDivElement | null>(null);

  /**
   * Apply theme: compute CSS vars (pure), then apply to document root (remove → set → mode → customCSS).
   */
  const applyTheme = useCallback((theme: ThemeConfig) => {
    if (typeof document === 'undefined') return;

    const root = document.documentElement;
    const { set, remove } = themeToCssVars(theme);

    remove.forEach((name) => root.style.removeProperty(name));
    Object.entries(set).forEach(([name, value]) => root.style.setProperty(name, value));

    root.classList.remove('light', 'dark');
    root.classList.add(theme.mode);

    // SECURITY NOTE: theme.customCSS is injected directly into a <style> tag.
    // If customCSS comes from an untrusted source (e.g., tenant-config API),
    // this can become a CSS-injection vector. Ensure:
    // 1. Source is trusted/authenticated
    // 2. Input is validated/sanitized
    // 3. Strict CSP (Content Security Policy) is applied
    // Consider restricting to curated token subsets instead of raw CSS for API-driven themes.
    if (theme.customCSS) {
      let styleElement = document.getElementById('custom-theme-styles');
      if (!styleElement) {
        styleElement = document.createElement('style');
        styleElement.id = 'custom-theme-styles';
        document.head.appendChild(styleElement);
      }
      styleElement.textContent = theme.customCSS;
    } else {
      const existingStyleElement = document.getElementById('custom-theme-styles');
      if (existingStyleElement && existingStyleElement.parentNode) {
        existingStyleElement.parentNode.removeChild(existingStyleElement);
      }
    }

    setCurrentTheme(theme);
  }, []);

  const withThemeTransition = useCallback(
    (theme: ThemeConfig) => {
      if (typeof document === 'undefined') {
        applyTheme(theme);
        return;
      }

      const root = document.documentElement;
      const overlay =
        themeTransitionOverlayRef.current ??
        (() => {
          const el = document.createElement('div');
          el.id = 'theme-transition-overlay';
          document.body.appendChild(el);
          themeTransitionOverlayRef.current = el;
          return el;
        })();

      if (themeTransitionTimeoutRef.current !== null) {
        window.clearTimeout(themeTransitionTimeoutRef.current);
      }

      const currentBg = getComputedStyle(root).getPropertyValue('--color-bg-default').trim();
      overlay.style.backgroundColor = currentBg || 'transparent';
      overlay.classList.remove('theme-transition-overlay--active');

      applyTheme(theme);

      requestAnimationFrame(() => {
        overlay.classList.add('theme-transition-overlay--active');
      });

      themeTransitionTimeoutRef.current = window.setTimeout(() => {
        if (overlay.parentNode) {
          overlay.parentNode.removeChild(overlay);
        }
        themeTransitionOverlayRef.current = null;
        themeTransitionTimeoutRef.current = null;
      }, 1900);
    },
    [applyTheme],
  );

  /**
   * Change tenant theme
   */
  const handleSetTheme = useCallback(
    (newTenantId: TenantId) => {
      const newTheme = getThemeByTenant(newTenantId);
      setTenantId(newTenantId);
      withThemeTransition({ ...newTheme, mode });

      // Persist to localStorage
      if (typeof window !== 'undefined') {
        localStorage.setItem('app-tenant-id', newTenantId);
      }
    },
    [mode, withThemeTransition]
  );

  /**
   * Change theme mode (light/dark)
   */
  const handleSetMode = useCallback(
    (newMode: ThemeMode) => {
      setMode(newMode);
      withThemeTransition({ ...currentTheme, mode: newMode });

      // Persist to localStorage
      if (typeof window !== 'undefined') {
        localStorage.setItem('app-theme-mode', newMode);
      }
    },
    [currentTheme, withThemeTransition]
  );

  useEffect(() => {
    return () => {
      if (themeTransitionTimeoutRef.current !== null) {
        window.clearTimeout(themeTransitionTimeoutRef.current);
      }
      const overlay = themeTransitionOverlayRef.current;
      if (overlay && overlay.parentNode) {
        overlay.parentNode.removeChild(overlay);
      }
      themeTransitionOverlayRef.current = null;
    };
  }, []);

  // Apply theme on mount and when tenant/mode changes.
  // Base theme (getThemeByTenant) provides full defaults; API tokens override only when present.
  useEffect(() => {
    const fetchAndApply = async () => {
      const baseTheme = getThemeByTenant(tenantId);
      const apiTokens: ApiThemeTokens | null = null;

      try {
        // Replace with your theme/tokens API call, e.g.:
        // const res = await themeApi.getTokens(tenantId);
        // apiTokens = res.tokens ?? null;
        // API can return partial tokens (e.g. only colors, or only borderRadius).
        // mergeThemeWithApiTokens() keeps base defaults for any missing keys.
      } catch {
        // No API or error: use base theme only (defaults from tenant theme / tokens.scss).
      }

      const mergedTheme = mergeThemeWithApiTokens(baseTheme, apiTokens);
      applyTheme({ ...mergedTheme, mode });
    };

    fetchAndApply();
  }, [tenantId, mode, applyTheme]);

  const contextValue: ThemeContextValue = {
    currentTheme,
    tenantId,
    mode,
    setTheme: handleSetTheme,
    setMode: handleSetMode,
    applyTheme,
  };

  return <ThemeContext.Provider value={contextValue}>{children}</ThemeContext.Provider>;
};

/**
 * Hook to access theme context
 *
 * Usage:
 * ```tsx
 * const { currentTheme, setTheme, mode, setMode } = useTheme();
 * ```
 */
const _noop = () => {};

export const useTheme = (): ThemeContextValue => {
  const context = useContext(ThemeContext);
  if (!context) {
    // Return a safe default when rendered outside a local ThemeProvider
    // (e.g. inside construct-ui which uses @riai/canvas-ui's ThemeProvider instead).
    return {
      currentTheme: getThemeByTenant('reinvention'),
      tenantId: 'reinvention',
      mode: 'light',
      setTheme: _noop,
      setMode: _noop,
      applyTheme: _noop,
    };
  }
  return context;
};
