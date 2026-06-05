import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { applyThemeToDocument } from '../theme/applyThemeToDocument';
import { mergeThemeWithApiTokens } from '../theme/mergeTheme';
import { resolveInitialTenantId, resolveInitialThemeMode } from '../theme/resolveTenant';
import { getThemeByTenant } from '../theme/themes';
import type {
  ApiThemeTokens,
  TenantId,
  ThemeConfig,
  ThemeContextValue,
  ThemeMode,
} from '../theme/types';

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

interface ThemeProviderProps {
  children: React.ReactNode;
  initialTenant?: TenantId;
  initialMode?: ThemeMode;
}

/**
 * Applies branding from themes.ts to CSS variables on :root.
 * SCSS only references var(--color-*); literals live in themes.ts.
 */
export const ThemeProvider: React.FC<ThemeProviderProps> = ({
  children,
  initialTenant = 'default',
  initialMode = 'light',
}) => {
  const [tenantId, setTenantId] = useState<TenantId>(() =>
    resolveInitialTenantId(initialTenant),
  );

  const [mode, setMode] = useState<ThemeMode>(() =>
    resolveInitialThemeMode(initialMode),
  );

  const [currentTheme, setCurrentTheme] = useState<ThemeConfig>(() =>
    getThemeByTenant(resolveInitialTenantId(initialTenant)),
  );

  const themeTransitionTimeoutRef = useRef<number | null>(null);
  const themeTransitionOverlayRef = useRef<HTMLDivElement | null>(null);

  const applyTheme = useCallback((theme: ThemeConfig) => {
    applyThemeToDocument(theme);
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

  const handleSetTheme = useCallback(
    (newTenantId: TenantId) => {
      const newTheme = getThemeByTenant(newTenantId);
      setTenantId(newTenantId);
      withThemeTransition({ ...newTheme, mode });

      if (typeof window !== 'undefined') {
        localStorage.setItem('app-tenant-id', newTenantId);
      }
    },
    [mode, withThemeTransition],
  );

  const handleSetMode = useCallback(
    (newMode: ThemeMode) => {
      setMode(newMode);
      withThemeTransition({ ...currentTheme, mode: newMode });

      if (typeof window !== 'undefined') {
        localStorage.setItem('app-theme-mode', newMode);
      }
    },
    [currentTheme, withThemeTransition],
  );

  useEffect(() => {
    return () => {
      if (themeTransitionTimeoutRef.current !== null) {
        window.clearTimeout(themeTransitionTimeoutRef.current);
      }
      const overlay = themeTransitionOverlayRef.current;
      if (overlay?.parentNode) {
        overlay.parentNode.removeChild(overlay);
      }
      themeTransitionOverlayRef.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    const baseTheme = getThemeByTenant(tenantId);
    const apiTokens: ApiThemeTokens | null = null;

    try {
      // Future: fetch partial ApiThemeTokens and merge over themes.ts
    } catch {
      // use base theme only
    }

    const mergedTheme = mergeThemeWithApiTokens(baseTheme, apiTokens);
    applyTheme({ ...mergedTheme, mode });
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

export const useTheme = (): ThemeContextValue => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};
