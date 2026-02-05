import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

import { mergeThemeWithApiTokens } from './mergeTheme';
import { getThemeByTenant } from './themes';
import type { ApiThemeTokens, TenantId, ThemeConfig, ThemeContextValue, ThemeMode } from './types';

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

// --- Helpers (pure, testable) ---

const toKebabCase = (str: string) =>
  str.replace(/([a-z0-9]|(?=[A-Z]))([A-Z])/g, '$1-$2').toLowerCase();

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

/** CSS var names from tokens.scss; removed when theme omits a category so stylesheet defaults apply. */
const DEFAULT_TYPOGRAPHY_VARS = [
  '--font-family-primary',
  '--font-family-secondary',
  '--font-family-monospace',
  '--font-size-hero',
  '--font-size-h1',
  '--font-size-h2',
  '--font-size-h3',
  '--font-size-subheading',
  '--font-size-body-lg',
  '--font-size-body-md',
  '--font-size-body-sm',
  '--font-size-caption',
  '--font-size-helper',
  '--font-line-height-hero',
  '--font-line-height-h1',
  '--font-line-height-h2',
  '--font-line-height-h3',
  '--font-line-height-subheading',
  '--font-line-height-body-lg',
  '--font-line-height-body-md',
  '--font-line-height-body-sm',
  '--font-line-height-caption',
  '--font-line-height-helper',
  '--font-weight-hero',
  '--font-weight-h1',
  '--font-weight-h2',
  '--font-weight-h3',
  '--font-weight-subheading',
  '--font-weight-body-lg',
  '--font-weight-body-md',
  '--font-weight-body-sm',
  '--font-weight-caption',
  '--font-weight-helper',
] as const;
const DEFAULT_SPACING_VARS = [
  '--spacing-xs',
  '--spacing-sm',
  '--spacing-md',
  '--spacing-lg',
  '--spacing-xl',
  '--spacing-xxl',
  '--spacing-3xl',
  '--spacing-default',
  '--spacing-large',
  '--spacing-xlarge',
] as const;
const DEFAULT_RADIUS_VARS = [
  '--radius-sm',
  '--radius-md',
  '--radius-lg',
  '--radius-xl',
  '--radius-2xl',
  '--radius-3xl',
  '--radius-full',
  '--radius-glass-sm',
  '--radius-glass-md',
  '--radius-glass-lg',
] as const;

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
 */
function themeToCssVars(theme: ThemeConfig): { set: CssVarMap; remove: string[] } {
  const set: CssVarMap = {};
  const remove: string[] = [];
  for (const { extract, defaultVars } of TOKEN_CATEGORIES) {
    const vars = extract(theme);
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

    if (theme.customCSS) {
      let styleElement = document.getElementById('custom-theme-styles');
      if (!styleElement) {
        styleElement = document.createElement('style');
        styleElement.id = 'custom-theme-styles';
        document.head.appendChild(styleElement);
      }
      styleElement.textContent = theme.customCSS;
    }

    setCurrentTheme(theme);
  }, []);

  /**
   * Change tenant theme
   */
  const handleSetTheme = useCallback(
    (newTenantId: TenantId) => {
      const newTheme = getThemeByTenant(newTenantId);
      setTenantId(newTenantId);
      applyTheme({ ...newTheme, mode });

      // Persist to localStorage
      if (typeof window !== 'undefined') {
        localStorage.setItem('app-tenant-id', newTenantId);
      }
    },
    [mode, applyTheme]
  );

  /**
   * Change theme mode (light/dark)
   */
  const handleSetMode = useCallback(
    (newMode: ThemeMode) => {
      setMode(newMode);
      applyTheme({ ...currentTheme, mode: newMode });

      // Persist to localStorage
      if (typeof window !== 'undefined') {
        localStorage.setItem('app-theme-mode', newMode);
      }
    },
    [currentTheme, applyTheme]
  );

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
export const useTheme = (): ThemeContextValue => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};
