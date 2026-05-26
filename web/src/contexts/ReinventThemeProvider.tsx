import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { useTheme } from './ThemeProvider';

/**
 * ReinventThemeProvider
 * ---------------------
 * Fallback / default theme context for the Reinvention.AI brand. Mirrors the
 * PPLThemeProvider pattern from the marketplace contribution app:
 *
 *   - Shadcn-style HSL CSS custom properties (`--primary`, `--background`, ...)
 *     stored as space-separated H S% L% strings so Tailwind can wrap them with
 *     `hsl(var(--primary))` and apply alpha.
 *   - Light / dark with localStorage persistence.
 *   - Optional controlled mode via the `theme` prop, with `onThemeChange`.
 *   - `accent()` and `p()` helpers return Tailwind className bundles so legacy
 *     components can opt in to brand-aware styles without touching
 *     tailwind.config.js.
 *
 * This provider is additive: it sets a different set of CSS vars than the
 * existing `ThemeProvider` (which uses `--color-*` style tokens), so the two
 * can coexist while we migrate components.
 */

export type ReinventTheme = 'light' | 'dark';

export const REINVENT_THEME_STORAGE_KEY = 'reinvent-theme';

interface ReinventThemeContextValue {
  theme: ReinventTheme;
  setTheme: (next: ReinventTheme | ((prev: ReinventTheme) => ReinventTheme)) => void;
  toggle: () => void;
}

const ReinventThemeContext = createContext<ReinventThemeContextValue>({
  theme: 'light',
  setTheme: () => {},
  toggle: () => {},
});

export const useReinventTheme = () => useContext(ReinventThemeContext);

/**
 * Reinvention.AI palette as Shadcn-style space-separated HSL strings.
 *
 * Source-of-truth color literals (kept in sync with library/styles/tokens.scss):
 *   brand teal       #46afb8 -> hsl(184 45% 50%)
 *   brand teal hover #38a3a5 -> hsl(181 49% 43%)
 *   brand teal pale  #9fdce1 -> hsl(186 54% 75%)
 *   brand gold       #d9a439 -> hsl(40 70% 54%)
 *   text primary     #1e163c -> hsl(253 46% 16%)
 *   text secondary   #74777a -> hsl(220 3% 47%)
 *   bg default       #fcfcfc -> hsl(0 0% 99%)
 *   bg muted         #f5f8f8 -> hsl(180 9% 97%)
 *   border default   #dfe7e8 -> hsl(187 14% 89%)
 *   bg default dark  #14141f -> hsl(240 22% 10%)
 *   bg elevated dark #1a1a27 -> hsl(240 20% 13%)
 *   border default d #2a3137 -> hsl(208 13% 19%)
 */
export const reinventionThemeVars = (theme: ReinventTheme): Record<string, string> => {
  const dark = theme === 'dark';

  return {
    '--background': dark ? '240 22% 10%' : '0 0% 99%',
    '--foreground': dark ? '0 0% 100%' : '253 46% 16%',

    '--card': dark ? '240 20% 13%' : '0 0% 100%',
    '--card-foreground': dark ? '0 0% 100%' : '253 46% 16%',

    '--popover': dark ? '240 20% 13%' : '0 0% 100%',
    '--popover-foreground': dark ? '0 0% 100%' : '253 46% 16%',

    '--primary': dark ? '184 45% 55%' : '184 45% 50%',
    '--primary-foreground': '0 0% 100%',
    '--primary-hover': dark ? '184 45% 48%' : '181 49% 43%',
    '--primary-light': '186 54% 75%',

    '--secondary': dark ? '240 19% 13%' : '180 9% 97%',
    '--secondary-foreground': dark ? '0 0% 100%' : '253 46% 16%',

    '--accent': '40 70% 54%',
    '--accent-foreground': '0 0% 100%',
    '--accent-hover': '38 56% 49%',

    '--muted': dark ? '240 19% 13%' : '180 9% 97%',
    '--muted-foreground': dark ? '213 12% 70%' : '220 3% 47%',

    '--destructive': dark ? '0 68% 60%' : '0 84% 60%',
    '--destructive-foreground': '0 0% 100%',

    '--success': '160 84% 39%',
    '--success-foreground': '0 0% 100%',
    '--warning': '38 92% 50%',
    '--warning-foreground': '0 0% 100%',
    '--info': '217 91% 60%',
    '--info-foreground': '0 0% 100%',

    '--border': dark ? '208 13% 19%' : '187 14% 89%',
    '--input': dark ? '208 13% 19%' : '187 14% 89%',
    '--ring': dark ? '184 45% 55%' : '184 45% 50%',

    '--sidebar-background': dark ? '240 22% 10%' : '0 0% 100%',
    '--sidebar-foreground': dark ? '213 12% 70%' : '220 5% 45%',
    '--sidebar-primary': dark ? '184 45% 55%' : '184 45% 50%',
    '--sidebar-primary-foreground': '0 0% 100%',
    '--sidebar-accent': dark ? '240 19% 13%' : '180 9% 97%',
    '--sidebar-accent-foreground': dark ? '0 0% 100%' : '253 46% 16%',
    '--sidebar-border': dark ? '208 13% 19%' : '187 14% 89%',
    '--sidebar-ring': dark ? '184 45% 55%' : '184 45% 50%',

    '--surface-elevated': dark ? '240 20% 13%' : '0 0% 100%',
    '--surface-glass': dark ? '240 22% 10% / 0.84' : '0 0% 99% / 0.85',

    '--gradient-primary': dark
      ? 'linear-gradient(135deg, hsl(184 45% 55%), hsl(40 70% 60%))'
      : 'linear-gradient(135deg, hsl(184 45% 50%), hsl(40 70% 54%))',
    '--gradient-subtle': dark
      ? 'linear-gradient(135deg, hsl(184 45% 50% / 0.16), hsl(40 70% 54% / 0.08))'
      : 'linear-gradient(135deg, hsl(184 45% 50% / 0.08), hsl(40 70% 54% / 0.05))',
    '--gradient-border': dark
      ? 'linear-gradient(135deg, hsl(184 45% 55% / 0.4), hsl(40 70% 60% / 0.2))'
      : 'linear-gradient(135deg, hsl(184 45% 50% / 0.3), hsl(40 70% 54% / 0.15))',

    '--shadow-sm': dark
      ? '0 1px 3px hsl(240 30% 4% / 0.5), 0 1px 2px hsl(240 30% 4% / 0.3)'
      : '0 1px 3px hsl(253 46% 16% / 0.05), 0 1px 2px hsl(253 46% 16% / 0.03)',
    '--shadow-md': dark
      ? '0 8px 24px hsl(240 30% 4% / 0.45), 0 2px 8px hsl(240 30% 4% / 0.28)'
      : '0 4px 16px hsl(253 46% 16% / 0.08), 0 2px 4px hsl(253 46% 16% / 0.04)',
    '--shadow-lg': dark
      ? '0 16px 48px hsl(240 30% 3% / 0.55), 0 6px 18px hsl(240 30% 4% / 0.35)'
      : '0 12px 40px hsl(253 46% 16% / 0.1), 0 4px 12px hsl(253 46% 16% / 0.05)',
    '--shadow-glow': dark
      ? '0 0 32px hsl(184 45% 50% / 0.18)'
      : '0 0 30px hsl(184 45% 50% / 0.14)',
  };
};

interface ReinventThemeProviderProps {
  children: ReactNode;
  /**
   * When provided ('light' | 'dark'), the provider runs in controlled mode and
   * ignores localStorage. Tenant wrappers can pass a fixed value to lock the
   * theme; otherwise the user-toggled state is used.
   */
  theme?: ReinventTheme;
  onThemeChange?: (theme: ReinventTheme) => void;
  /**
   * Apply CSS vars (and `light`/`dark` class) to `document.documentElement`
   * whenever the theme changes. Defaults to true; pass false when a parent
   * provider already owns the root styles and you only need the React context.
   */
  applyToRoot?: boolean;
}

export const ReinventThemeProvider = ({
  children,
  theme: controlledTheme,
  onThemeChange,
  applyToRoot = true,
}: ReinventThemeProviderProps) => {
  const isControlled = controlledTheme === 'light' || controlledTheme === 'dark';

  const [uncontrolledTheme, setUncontrolledTheme] = useState<ReinventTheme>(() => {
    if (isControlled) return controlledTheme as ReinventTheme;
    try {
      const saved = window.localStorage.getItem(REINVENT_THEME_STORAGE_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // localStorage may be unavailable (SSR, privacy mode); fall through.
    }
    return 'light';
  });

  const theme: ReinventTheme = isControlled ? (controlledTheme as ReinventTheme) : uncontrolledTheme;

  const setTheme = useCallback<ReinventThemeContextValue['setTheme']>(
    (next) => {
      const resolved =
        typeof next === 'function'
          ? (next as (prev: ReinventTheme) => ReinventTheme)(theme)
          : next;
      if (!isControlled) setUncontrolledTheme(resolved);
      onThemeChange?.(resolved);
    },
    [theme, isControlled, onThemeChange]
  );

  const toggle = useCallback(() => {
    setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
  }, [setTheme]);

  useEffect(() => {
    if (isControlled) return;
    try {
      window.localStorage.setItem(REINVENT_THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage failures
    }
  }, [isControlled, theme]);

  useEffect(() => {
    if (!applyToRoot || typeof document === 'undefined') return;
    const root = document.documentElement;
    const vars = reinventionThemeVars(theme);
    Object.entries(vars).forEach(([name, value]) => root.style.setProperty(name, value));
    root.classList.remove('light', 'dark');
    root.classList.add(theme);
  }, [theme, applyToRoot]);

  const value = useMemo<ReinventThemeContextValue>(
    () => ({ theme, setTheme, toggle }),
    [theme, setTheme, toggle]
  );

  return <ReinventThemeContext.Provider value={value}>{children}</ReinventThemeContext.Provider>;
};

/**
 * Bridge that wires `ReinventThemeProvider` to the existing `ThemeProvider`'s
 * `mode` so a single dark/light toggle drives both systems. Mount this inside
 * an existing `<ThemeProvider>` tree:
 *
 * ```tsx
 * <ThemeProvider initialTenant="default" initialMode="light">
 *   <ReinventThemeBridge>{children}</ReinventThemeBridge>
 * </ThemeProvider>
 * ```
 *
 * The bridge runs `ReinventThemeProvider` in controlled mode, so its own
 * localStorage persistence is bypassed in favor of the existing
 * `app-theme-mode` key already managed by `ThemeProvider`.
 */
export const ReinventThemeBridge = ({ children }: { children: ReactNode }) => {
  const { mode } = useTheme();
  return <ReinventThemeProvider theme={mode}>{children}</ReinventThemeProvider>;
};

/**
 * Tailwind className bundle for accent (brand teal -> gold) elements.
 * Use for primary CTAs, "Run Agent" buttons, accent badges, focus rings, etc.
 * Returns arbitrary-value classes so callers don't need tailwind.config.js
 * changes; safelist them in the Tailwind config if purge becomes an issue.
 */
export const accent = (theme: ReinventTheme) => {
  const dark = theme === 'dark';

  return {
    color: 'hsl(184 45% 50%)',
    softBg: 'bg-[hsl(184_45%_50%/0.15)]',
    softText: 'text-[hsl(184_45%_50%)]',
    softHover: 'hover:bg-[hsl(184_45%_50%/0.2)]',
    border: 'border-[hsl(184_45%_50%)]',
    borderHover: 'hover:border-[hsl(184_45%_50%/0.5)]',
    solidBg: 'bg-[hsl(184_45%_50%)]',
    solidHover: 'hover:bg-[hsl(181_49%_43%)]',
    solidShadow: 'shadow-[0_1px_8px_hsl(184_45%_50%/0.25)]',
    gradient: 'from-[hsl(184_45%_50%)] to-[hsl(40_70%_54%)]',
    focusRing: 'focus:ring-[hsl(184_45%_50%/0.3)]',
    metadataBadgeBg: dark ? 'bg-[hsl(184_30%_18%)]' : 'bg-[hsl(186_54%_94%)]',
    metadataBadgeText: dark ? 'text-[hsl(184_45%_72%)]' : 'text-[hsl(184_45%_38%)]',
    runAgentBg: dark
      ? 'bg-gradient-to-r from-[hsl(184_45%_40%)] to-[hsl(40_70%_50%)]'
      : 'bg-gradient-to-r from-[hsl(184_45%_50%)] to-[hsl(40_70%_54%)]',
    runAgentHover: dark
      ? 'hover:from-[hsl(184_45%_36%)] hover:to-[hsl(40_70%_46%)]'
      : 'hover:from-[hsl(184_45%_46%)] hover:to-[hsl(40_70%_50%)]',
    runAgentShadow: dark
      ? 'shadow-[0_8px_18px_hsl(184_45%_40%/0.24)]'
      : 'shadow-[0_8px_18px_hsl(184_45%_50%/0.28)]',
  };
};

/**
 * Reinvention.AI palette helpers — full set of Tailwind classes for shells,
 * sidebars, headers, cards, inputs, filters and table rows. Mirrors `p()`
 * from the reference PPL provider so the same call sites can adopt this
 * provider with a one-line import swap.
 */
export const p = (theme: ReinventTheme) => {
  const light = theme === 'light';

  return {
    pageBg: light ? 'bg-[hsl(0_0%_99%)]' : 'bg-[hsl(240_22%_10%)]',
    sidebarBg: light ? 'bg-white' : 'bg-[hsl(240_22%_10%)]',
    headerBg: light ? 'bg-white/90' : 'bg-[hsl(240_20%_13%/0.92)]',
    border: light ? 'border-[hsl(187_14%_89%)]' : 'border-[hsl(208_13%_19%)]',
    borderSubtle: light ? 'border-[hsl(220_13%_91%)]' : 'border-[hsl(240_15%_16%)]',
    cardBg: light ? 'bg-white' : 'bg-[hsl(240_20%_13%)]',
    cardHoverBorder: light
      ? 'hover:border-[hsl(184_45%_50%/0.45)]'
      : 'hover:border-[hsl(184_45%_55%/0.4)]',
    textPrimary: light ? 'text-[hsl(253_46%_16%)]' : 'text-[hsl(0_0%_100%)]',
    textSecondary: light ? 'text-[hsl(220_3%_47%)]' : 'text-[hsl(213_12%_72%)]',
    textMuted: light ? 'text-[hsl(220_9%_64%)]' : 'text-[hsl(213_8%_55%)]',
    textLabel: light ? 'text-[hsl(220_5%_45%)]' : 'text-[hsl(213_10%_70%)]',
    navText: light ? 'text-[hsl(220_5%_45%)]' : 'text-[hsl(213_10%_70%)]',
    navHover: light
      ? 'hover:text-[hsl(253_46%_16%)] hover:bg-[hsl(180_9%_94%)]'
      : 'hover:text-white hover:bg-[hsl(240_18%_16%)]',
    inputBg: light ? 'bg-[hsl(180_9%_97%)]' : 'bg-[hsl(240_18%_16%)]',
    inputBorder: light ? 'border-[hsl(187_14%_89%)]' : 'border-[hsl(208_13%_22%)]',
    inputText: light ? 'text-[hsl(253_46%_16%)]' : 'text-white',
    inputPlaceholder: light
      ? 'placeholder:text-[hsl(220_9%_64%)]'
      : 'placeholder:text-[hsl(213_8%_50%)]',
    filterInactiveBg: light ? 'bg-[hsl(180_9%_97%)]' : 'bg-[hsl(240_18%_16%)]',
    filterInactiveText: light ? 'text-[hsl(220_5%_45%)]' : 'text-[hsl(213_10%_70%)]',
    filterInactiveBorder: light ? 'border-[hsl(187_14%_89%)]' : 'border-[hsl(208_13%_22%)]',
    filterInactiveHover: light
      ? 'hover:text-[hsl(253_46%_16%)] hover:bg-[hsl(180_9%_92%)]'
      : 'hover:text-white hover:bg-[hsl(240_18%_18%)]',
    sectionLabel: light ? 'text-[hsl(220_9%_64%)]' : 'text-[hsl(213_8%_55%)]',
    tableRowHover: light ? 'hover:bg-[hsl(180_9%_96%)]' : 'hover:bg-[hsl(240_18%_14%)]',
    heroSubtext: light ? 'text-[hsl(220_5%_45%)]' : 'text-[hsl(213_10%_70%)]',
    detailBtnText: light ? 'text-[hsl(220_5%_45%)]' : 'text-[hsl(213_10%_70%)]',
    detailBtnHover: light
      ? 'hover:text-[hsl(253_46%_16%)] hover:bg-[hsl(180_9%_94%)]'
      : 'hover:text-white hover:bg-[hsl(240_18%_16%)]',
    glowLine: light ? 'via-[hsl(184_45%_50%/0.1)]' : 'via-[hsl(184_45%_55%/0.2)]',
    glowLineHover: light
      ? 'group-hover:via-[hsl(184_45%_50%/0.25)]'
      : 'group-hover:via-[hsl(184_45%_55%/0.5)]',
    glowOrb: light ? 'bg-[hsl(184_45%_50%/0.03)]' : 'bg-[hsl(184_45%_55%/0.05)]',
    glowOrbHover: light
      ? 'group-hover:bg-[hsl(184_45%_50%/0.06)]'
      : 'group-hover:bg-[hsl(184_45%_55%/0.1)]',
    pillBg: light ? 'bg-[hsl(184_45%_50%/0.08)]' : 'bg-[hsl(184_45%_55%/0.12)]',
    pillBorder: light ? 'border-[hsl(184_45%_50%/0.15)]' : 'border-[hsl(184_45%_55%/0.22)]',
  };
};
