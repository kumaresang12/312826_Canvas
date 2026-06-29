import React, { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AuthAdapter, AuthUser, SidebarConfig } from '@riai/canvas-contracts';
import { useAuth, FlagsContext } from '@riai/canvas-contracts';
import { ToastProvider } from '@riai/canvas-ui';
import { AuthProvider } from './AuthProvider';
import { PluginRegistryProvider } from './PluginRegistryProvider';
import { getAvailableAdapters } from '../auth/Adapters';
import { setAdapter } from '../auth/adapterInstance';
import { BrandingProvider, type ShellBranding } from '../branding/BrandingContext';
import { AuthConfigContext, DEFAULT_AUTH_CONFIG, type AuthConfig } from '../contexts/AuthConfigContext';
import { SidebarDataProvider } from '../sidebar/SidebarDataContext';

/** Parse the VITE_CANVAS_FLAGS env var (a JSON object of name → boolean). */
function envFlags(): Record<string, boolean> {
  const raw = import.meta.env.VITE_CANVAS_FLAGS;
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    console.warn('[Canvas] VITE_CANVAS_FLAGS is not valid JSON — ignoring.');
    return {};
  }
}

/** Context handed to a host app's `init` function (runs after auth is ready). */
export interface CanvasInitContext {
  /** The authenticated user (null if not authenticated). */
  user: AuthUser | null;
}

/** Built-in loading screen. Override via the `splash` prop on CanvasProvider. */
const DefaultSplash: React.FC = () => {
  const appName = (typeof document !== 'undefined' && document.title) || '';
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100vh',
        gap: 20,
        background:
          'radial-gradient(120% 120% at 50% 0%, var(--riai-surface-variant, #f5f5f5) 0%, var(--riai-surface, #ffffff) 60%)',
        color: 'var(--riai-text-secondary, #666666)',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        animation: 'canvas-splash-fade 0.4s ease',
      }}
    >
      {/* Gradient ring spinner (conic gradient masked into a ring) */}
      <div
        style={{
          width: 56,
          height: 56,
          borderRadius: '50%',
          background:
            'conic-gradient(from 0deg, var(--riai-primary, #1976d2), #8b5cf6, transparent 75%)',
          WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 5px), #000 0)',
          mask: 'radial-gradient(farthest-side, transparent calc(100% - 5px), #000 0)',
          animation: 'canvas-splash-spin 0.9s linear infinite',
        }}
      />
      {appName && (
        <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--riai-text-primary, #111827)', letterSpacing: 0.2 }}>
          {appName}
        </div>
      )}
      <div style={{ fontSize: 13, letterSpacing: 0.3 }}>Loading…</div>
      <style>
        {'@keyframes canvas-splash-spin { to { transform: rotate(360deg); } }' +
          '@keyframes canvas-splash-fade { from { opacity: 0; } to { opacity: 1; } }'}
      </style>
    </div>
  );
};

/**
 * Runs the host app's `init` once auth has loaded (so init can use the user),
 * showing the splash until both auth and init are done. Rendered inside
 * AuthProvider so it can read auth state.
 */
const InitGate: React.FC<{
  init?: (ctx: CanvasInitContext) => Promise<void> | void;
  splash: ReactNode;
  children: ReactNode;
}> = ({ init, splash, children }) => {
  const { state, user } = useAuth();
  const [done, setDone] = useState(!init); // no init → ready as soon as auth loads

  useEffect(() => {
    if (state === 'loading' || !init) return;
    let mounted = true;
    void Promise.resolve(init({ user }))
      .catch((err) => console.error('[Canvas] app init failed:', err))
      .finally(() => {
        if (mounted) setDone(true);
      });
    return () => {
      mounted = false;
    };
    // Run once, when auth transitions to loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  if (state === 'loading' || !done) return <>{splash}</>;
  return <>{children}</>;
};

/**
 * One-stop provider for Canvas host apps.
 *
 * Bootstraps the auth adapter (selected via the VITE_CANVAS_AUTH env var), wires
 * up AuthProvider + PluginRegistryProvider (so useAuth() / usePlugins() work
 * everywhere, including the shell's own routes), and gates the app behind a
 * single loading screen until the whole boot is done:
 *
 *   adapter resolved → auth loaded → app init() → app renders
 *
 * Host apps wrap their routes with this, inside ThemeProvider:
 *
 *   <ThemeProvider>
 *     <CanvasProvider
 *       splash={<MySplash />}            // optional — defaults to a built-in splash
 *       init={async ({ user }) => {      // optional — runs after auth, before render
 *         await loadPreferences(user?.id);
 *       }}
 *     >
 *       <BrowserRouter>
 *         <AppRoutes layout={AppLayout} />
 *       </BrowserRouter>
 *     </CanvasProvider>
 *   </ThemeProvider>
 */
export const CanvasProvider: React.FC<{
  children: ReactNode;
  /** Loading screen shown for the entire boot. Defaults to a built-in splash. */
  splash?: ReactNode;
  /** @deprecated use `splash`. */
  fallback?: ReactNode;
  /** Async app init, run once after auth is ready and before the app renders. */
  init?: (ctx: CanvasInitContext) => Promise<void> | void;
  /** Feature flags, merged over VITE_CANVAS_FLAGS. Read via useFeatureFlag(). */
  flags?: Record<string, boolean>;
  /**
   * Shell chrome branding (logo, Support link, header actions). Omitted fields
   * fall back to the RIAI defaults. See ShellBranding.
   */
  branding?: ShellBranding;
  /**
   * Auth gate behaviour. Defaults to `{ autoLogin: true }` — the production gate that
   * bounces unauthenticated users directly to SSO with no landing page.
   *
   * Set `autoLogin: false` to show a landing/splash page instead. The shell
   * automatically mounts the built-in `CanvasLandingPage` at `loginPath` (default `/`)
   * as a full-screen bypass route — reading `appName` from your branding config. After
   * login, users are sent to `?returnTo` (if set by a guarded-route redirect) or to
   * `successPath` (defaults to the first registered plugin route).
   *
   * Override only what you need:
   *   `{ autoLogin: false }` — built-in landing at '/', successPath auto-detected
   *   `{ autoLogin: false, successPath: '/dashboard' }` — explicit post-login target
   *   `{ autoLogin: false, loginPath: '/login' }` — custom landing path
   *
   * To use a fully custom landing (different branding/layout) register a plugin at
   * `loginPath` with `bypassLayout: true` — the plugin wins over the built-in.
   */
  auth?: Partial<AuthConfig>;
  /**
   * Sidebar data adapter and section visibility config.
   * Provide an adapter to enable the projects, chats, favorites, and archived sections.
   * Without an adapter those sections render a skeleton — they never throw.
   *
   * Example:
   *   sidebar={{ adapter: new RiaiSidebarAdapter(apiClient), sections: { archived: true } }}
   */
  sidebar?: SidebarConfig;
}> = ({ children, splash, fallback, init, flags, branding, auth, sidebar }) => {
  const splashNode = splash ?? fallback ?? <DefaultSplash />;
  const [adapter, setAdapterState] = useState<AuthAdapter | null>(null);
  const resolvedFlags = useMemo(() => ({ ...envFlags(), ...(flags ?? {}) }), [flags]);
  const authConfig = useMemo<AuthConfig>(() => ({ ...DEFAULT_AUTH_CONFIG, ...auth }), [auth]);
  // Stabilize the sidebar config object so SidebarDataProvider doesn't re-fetch
  // when the host app passes an inline object literal. The adapter instance is the
  // meaningful identity — sections are static config that don't drive re-fetches.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sidebarConfig = useMemo(() => sidebar, [sidebar?.adapter]);

  useEffect(() => {
    let mounted = true;
    void (async () => {
      const resolved = await getAvailableAdapters();
      setAdapter(resolved); // make it available to non-React callers
      if (mounted) setAdapterState(resolved);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  if (!adapter) return <>{splashNode}</>;

  return (
    <AuthConfigContext.Provider value={authConfig}>
      <FlagsContext.Provider value={resolvedFlags}>
        <BrandingProvider branding={branding}>
          <AuthProvider adapter={adapter}>
            <PluginRegistryProvider>
              <ToastProvider>
                <InitGate init={init} splash={splashNode}>
                  <SidebarDataProvider config={sidebarConfig}>
                    {children}
                  </SidebarDataProvider>
                </InitGate>
              </ToastProvider>
            </PluginRegistryProvider>
          </AuthProvider>
        </BrandingProvider>
      </FlagsContext.Provider>
    </AuthConfigContext.Provider>
  );
};
