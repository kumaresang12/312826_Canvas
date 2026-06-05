import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import {
  fetchClientBrandingTokens,
  shouldLoadBrandingFromApi,
} from '../api/branding-api';
import { getMockClientBrandingResponse } from '../mocks/clientBrandingFixtures';
import { mapApiBrandingResponse } from '../theme/mapApiBrandingResponse';
import { resolveBrandingStyle } from '../theme/applyBrandingStyle';
import { applyThemeToDocument } from '../theme/applyThemeToDocument';
import {
  persistClientBrandingPresetId,
  resolveClientBrandingPresetId,
} from '../theme/clientBrandingPresets';
import { mergeThemeWithApiTokens } from '../theme/mergeTheme';
import { resolveInitialTenantId, resolveInitialThemeMode } from '../theme/resolveTenant';
import { getThemeByTenant } from '../theme/themes';
import type {
  ApiThemeTokens,
  ClientBrandingPresetId,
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

function buildMergedTheme(
  tenantId: TenantId,
  mode: ThemeMode,
  apiTokens: ApiThemeTokens | null,
): ThemeConfig {
  const baseTheme = getThemeByTenant(tenantId);
  return { ...mergeThemeWithApiTokens(baseTheme, apiTokens), mode };
}

/**
 * Applies branding from themes.ts, merged with optional API tokens, to CSS variables on :root.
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

  const [clientBrandingPresetId, setClientBrandingPresetId] =
    useState<ClientBrandingPresetId>(() => resolveClientBrandingPresetId());

  const [apiTokens, setApiTokens] = useState<ApiThemeTokens | null>(null);
  const [apiTokensLoaded, setApiTokensLoaded] = useState(false);

  const [currentTheme, setCurrentTheme] = useState<ThemeConfig>(() =>
    buildMergedTheme(resolveInitialTenantId(initialTenant), resolveInitialThemeMode(initialMode), null),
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

  const applyApiBrandingTokens = useCallback((tokens: ApiThemeTokens | null) => {
    setApiTokens(tokens);
    setApiTokensLoaded(true);
  }, []);

  const handleSetClientBrandingPreset = useCallback(
    (presetId: ClientBrandingPresetId) => {
      persistClientBrandingPresetId(presetId);
      setClientBrandingPresetId(presetId);

      if (tenantId === 'client') {
        setApiTokens(
          mapApiBrandingResponse(getMockClientBrandingResponse('client', presetId)),
        );
        setApiTokensLoaded(true);
      }
    },
    [tenantId],
  );

  const handleSetTheme = useCallback((newTenantId: TenantId) => {
    setTenantId(newTenantId);
    setApiTokens(null);
    setApiTokensLoaded(false);

    if (typeof window !== 'undefined') {
      localStorage.setItem('app-tenant-id', newTenantId);
    }
  }, []);

  const handleSetMode = useCallback(
    (newMode: ThemeMode) => {
      setMode(newMode);
      withThemeTransition(buildMergedTheme(tenantId, newMode, apiTokens));

      if (typeof window !== 'undefined') {
        localStorage.setItem('app-theme-mode', newMode);
      }
    },
    [tenantId, apiTokens, withThemeTransition],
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

  useEffect(() => {
    let cancelled = false;

    if (!shouldLoadBrandingFromApi(tenantId)) {
      setApiTokens(null);
      setApiTokensLoaded(true);
      return undefined;
    }

    // Dev: apply mock immediately so Default ↔ Client toggle is visibly drastic.
    if (import.meta.env.DEV && tenantId === 'client') {
      setApiTokens(
        mapApiBrandingResponse(
          getMockClientBrandingResponse(tenantId, clientBrandingPresetId),
        ),
      );
      setApiTokensLoaded(true);
    } else {
      setApiTokensLoaded(false);
    }

    void fetchClientBrandingTokens(tenantId, clientBrandingPresetId).then((tokens) => {
      if (cancelled) return;
      if (tokens) setApiTokens(tokens);
      setApiTokensLoaded(true);
    });

    return () => {
      cancelled = true;
    };
  }, [tenantId, clientBrandingPresetId]);

  useLayoutEffect(() => {
    if (!apiTokensLoaded) return;

    const mergedTheme = buildMergedTheme(tenantId, mode, apiTokens);
    applyTheme(mergedTheme);
  }, [tenantId, mode, apiTokens, apiTokensLoaded, applyTheme]);

  const contextValue: ThemeContextValue = {
    currentTheme,
    tenantId,
    brandingStyle: resolveBrandingStyle(currentTheme),
    clientBrandingPresetId,
    mode,
    setTheme: handleSetTheme,
    setClientBrandingPreset: handleSetClientBrandingPreset,
    setMode: handleSetMode,
    applyTheme,
    applyApiBrandingTokens,
    isBrandingFromApi: apiTokens != null,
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
