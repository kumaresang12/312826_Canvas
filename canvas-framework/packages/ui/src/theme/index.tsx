import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import '../styles.css';

import { mergeThemeWithApiTokens } from './mergeTheme';
import { getThemeByTenant } from './themes';
import type {
  ApiThemeTokens,
  TenantId,
  ThemeConfig,
  ThemeContextValue,
  ThemeMode,
} from './types';

export type {
  ApiThemeTokens,
  ColorPalette,
  TenantId,
  ThemeConfig,
  ThemeContextValue,
  ThemeMode,
  TypographyConfig,
} from './types';
export { defaultTheme, getThemeByTenant, reinventionTheme, accentureTheme, themes } from './themes';
export { mergeThemeWithApiTokens } from './mergeTheme';

/**
 * Tenant-aware ThemeProvider, ported from web/src/contexts/ThemeProvider.tsx
 * (the real RIAI shell). Converts theme tokens to CSS custom properties on the
 * document root and toggles the `light`/`dark` class. Dark mode is driven by
 * merging `darkColors` over `colors` at runtime — those inline --color-* values
 * win over the static .dark / [data-theme='dark'] block in styles.css, which
 * remains a fallback for tokens not part of the color palette (shadows, hover
 * backgrounds, etc.).
 *
 * The context value carries BOTH the RIAI shape ({ mode, setMode, currentTheme,
 * tenantId, setTheme, applyTheme }) and legacy aliases ({ themeMode, setThemeMode,
 * toggleTheme }) so existing call sites keep compiling during the migration.
 * Removing the legacy aliases is a later cleanup task.
 */

const TENANT_STORAGE_KEY = 'app-tenant-id';
const MODE_STORAGE_KEY = 'app-theme-mode';

// --- Helpers (pure, testable) ---

// camelCase/PascalCase → kebab-case.
const toKebabCase = (str: string) =>
  str
    .replace(/([a-z0-9]|(?=[A-Z]))([A-Z])/g, '$1-$2')
    .replace(/^-/, '')
    .toLowerCase();

/** Flatten a record to CSS custom properties with a prefix; keys become kebab-case. */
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

/** CSS var names from styles.css; removed when theme omits a category so stylesheet defaults apply. */
const DEFAULT_TYPOGRAPHY_VARS = [
  ...FONT_FAMILY_KEYS.map((k) => `--font-family-${k}`),
  ...TYPOGRAPHY_KEYS.flatMap((k) => [
    `--font-size-${k}`,
    `--font-line-height-${k}`,
    `--font-weight-${k}`,
  ]),
] as unknown as readonly string[];
const DEFAULT_SPACING_VARS = SPACING_KEYS.map(
  (k) => `--spacing-${k}`,
) as unknown as readonly string[];
const DEFAULT_RADIUS_VARS = RADIUS_KEYS.map((k) => `--radius-${k}`) as unknown as readonly string[];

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
 * When in dark mode, merge darkColors into colors so they override for dark mode only.
 */
function themeToCssVars(theme: ThemeConfig): { set: CssVarMap; remove: string[] } {
  const set: CssVarMap = {};
  const remove: string[] = [];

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

/**
 * Context value: RIAI shape + legacy aliases (kept for migration).
 */
export interface UiThemeContextValue extends ThemeContextValue {
  /** @deprecated use `mode` */
  themeMode: ThemeMode;
  /** @deprecated use `setMode` */
  setThemeMode: (mode: ThemeMode) => void;
  /** Toggle light/dark mode */
  toggleTheme: () => void;
}

const ThemeContext = createContext<UiThemeContextValue | undefined>(undefined);

interface ThemeProviderProps {
  children: ReactNode;
  initialTenant?: TenantId;
  initialMode?: ThemeMode;
  /** @deprecated use `initialMode` */
  defaultMode?: ThemeMode;
}

export const ThemeProvider: React.FC<ThemeProviderProps> = ({
  children,
  initialTenant = 'default',
  initialMode,
  defaultMode,
}) => {
  const startMode: ThemeMode = initialMode ?? defaultMode ?? 'light';

  const [tenantId, setTenantId] = useState<TenantId>(() => {
    if (typeof window !== 'undefined') {
      return (localStorage.getItem(TENANT_STORAGE_KEY) as TenantId) || initialTenant;
    }
    return initialTenant;
  });

  const [mode, setMode] = useState<ThemeMode>(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem(MODE_STORAGE_KEY);
      return stored === 'light' || stored === 'dark' ? stored : startMode;
    }
    return startMode;
  });

  const [currentTheme, setCurrentTheme] = useState<ThemeConfig>(() => getThemeByTenant(tenantId));

  /**
   * Apply theme: compute CSS vars (pure), then apply to document root
   * (remove → set → mode class + data-theme → customCSS).
   */
  const applyTheme = useCallback((theme: ThemeConfig) => {
    if (typeof document === 'undefined') return;

    const root = document.documentElement;
    const { set, remove } = themeToCssVars(theme);

    remove.forEach((name) => root.style.removeProperty(name));
    Object.entries(set).forEach(([name, value]) => root.style.setProperty(name, value));

    // Set both the RIAI `.light`/`.dark` class AND the data-theme attribute so
    // the static dark-mode block in styles.css applies whichever selector a
    // consumer relies on.
    root.classList.remove('light', 'dark');
    root.classList.add(theme.mode);
    root.setAttribute('data-theme', theme.mode);

    // SECURITY NOTE: theme.customCSS is injected directly into a <style> tag.
    // If customCSS comes from an untrusted source (e.g. tenant-config API),
    // this can become a CSS-injection vector. Ensure the source is trusted,
    // input is validated, and a strict CSP is applied.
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
      if (existing && existing.parentNode) {
        existing.parentNode.removeChild(existing);
      }
    }

    setCurrentTheme(theme);
  }, []);

  const handleSetTheme = useCallback(
    (newTenantId: TenantId) => {
      const newTheme = getThemeByTenant(newTenantId);
      setTenantId(newTenantId);
      applyTheme({ ...newTheme, mode });
      if (typeof window !== 'undefined') {
        localStorage.setItem(TENANT_STORAGE_KEY, newTenantId);
      }
    },
    [mode, applyTheme],
  );

  const handleSetMode = useCallback(
    (newMode: ThemeMode) => {
      setMode(newMode);
      applyTheme({ ...currentTheme, mode: newMode });
      if (typeof window !== 'undefined') {
        localStorage.setItem(MODE_STORAGE_KEY, newMode);
      }
    },
    [currentTheme, applyTheme],
  );

  const toggleTheme = useCallback(() => {
    handleSetMode(mode === 'light' ? 'dark' : 'light');
  }, [mode, handleSetMode]);

  // Apply theme on mount and when tenant/mode changes.
  // Base theme (getThemeByTenant) provides full defaults; API tokens override
  // only when present (none today — wired for a future tokens API).
  useEffect(() => {
    const baseTheme = getThemeByTenant(tenantId);
    const apiTokens: ApiThemeTokens | null = null;
    const mergedTheme = mergeThemeWithApiTokens(baseTheme, apiTokens);
    applyTheme({ ...mergedTheme, mode });
  }, [tenantId, mode, applyTheme]);

  const contextValue: UiThemeContextValue = {
    currentTheme,
    tenantId,
    mode,
    setTheme: handleSetTheme,
    setMode: handleSetMode,
    applyTheme,
    // Legacy aliases (migration)
    themeMode: mode,
    setThemeMode: handleSetMode,
    toggleTheme,
  };

  return <ThemeContext.Provider value={contextValue}>{children}</ThemeContext.Provider>;
};

/**
 * Hook to access theme context.
 *
 * ```tsx
 * const { mode, setMode, currentTheme, setTheme } = useTheme();
 * ```
 */
export const useTheme = (): UiThemeContextValue => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};
