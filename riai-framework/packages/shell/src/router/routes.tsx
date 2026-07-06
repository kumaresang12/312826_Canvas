import React, { useContext } from 'react';
import { Routes, Route, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { HelloWorld, PageLayout } from '@riai/canvas-ui';
import { pluginRegistry } from '../services/PluginRegistry';
import { ROUTE_PATHS } from './paths';
import { Layout } from '../components/Layout/Layout';
import { GuestErrorBoundary } from '../components/GuestErrorBoundary';
import { UserProfilePage } from '../components/UserProfilePage/UserProfilePage';
import { NotFound } from '../components/NotFound/NotFound';
import { ErrorBoundary, DefaultErrorPage, type ErrorPageProps } from '../components/ErrorBoundary/ErrorBoundary';
import { useAuth } from '../hooks/useAuth';
import { AuthConfigContext } from '../contexts/AuthConfigContext';
import { CanvasLandingPage } from '../components/LandingPage/CanvasLandingPage';

/**
 * Decide what a route guard should do, given auth state + the host's auth config.
 * Pure (exported for testing). Outcomes:
 *   'allow'          render the route
 *   'blank'          render nothing (auth still loading, or auto-login is bouncing to SSO)
 *   'redirect-login' send to the app's login landing (unauthenticated, guarded route)
 *   'forbidden'      authenticated but missing a required group (access denied)
 */
export type RouteAccess = 'allow' | 'blank' | 'redirect-login' | 'forbidden';
export function resolveRouteAccess(opts: {
  state: 'loading' | 'loaded';
  isAuthenticated: boolean;
  userGroups: string[];
  requiredGroups: string[];
  autoLogin: boolean;
  hasLoginPath: boolean;
}): RouteAccess {
  if (opts.state === 'loading') return 'blank';
  if (!opts.isAuthenticated) {
    // autoLogin=true: AuthProvider is bouncing to SSO — render nothing meanwhile.
    if (opts.autoLogin) return 'blank';
    // autoLogin=false (own login landing): public routes render; guarded routes go to login.
    if (opts.requiredGroups.length === 0) return 'allow';
    return opts.hasLoginPath ? 'redirect-login' : 'blank';
  }
  if (opts.requiredGroups.length === 0) return 'allow';
  return opts.requiredGroups.some((g) => opts.userGroups.includes(g)) ? 'allow' : 'forbidden';
}

const ShellHome: React.FC = () => {
  const { user } = useAuth();
  return (
    <div>
      <h2 style={{ marginBottom: 8, color: 'var(--riai-text-primary)' }}>Canvas</h2>
      <p style={{ color: 'var(--riai-text-secondary)', fontSize: 14, marginBottom: 24 }}>
        Select a plugin from the sidebar to get started.
      </p>
      {/*
        <HelloWorld> is a standard @riai/canvas-ui component.
        If hello-world-plugin is loaded, its componentOverride fires here automatically.
      */}
      <HelloWorld message={`Welcome, ${user?.name ?? user?.email ?? 'there'}!`} />
    </div>
  );
};

/**
 * Wraps a plugin's page component in a CSS custom-property scope when the
 * plugin declares `themeTokens`. This is the design-language isolation
 * boundary (see docs/design-language.md): the plugin's pages render inside the
 * scope and pick up the overridden tokens; shell chrome (sidebar, header)
 * renders outside and keeps the shell's own token values.
 *
 * If the plugin has no themeTokens the wrapper is a pass-through — zero cost.
 */
const PluginLoading: React.FC = () => {
  return null;
  // return <div style={{ padding: 24, fontSize: 14, color: 'var(--riai-text-secondary)' }}>Loading…</div>
}

const PluginScopeWrapper: React.FC<{
  Component: React.ComponentType;
  themeTokens?: Record<string, string>;
}> = ({ Component, themeTokens }) => {
  // Plugin page components may be React.lazy (code-split, loaded on navigation),
  // so render them inside a Suspense boundary.
  const content = (
    <React.Suspense fallback={<PluginLoading />}>
      <Component />
    </React.Suspense>
  );
  if (!themeTokens || Object.keys(themeTokens).length === 0) {
    return content;
  }
  return <div style={themeTokens as React.CSSProperties}>{content}</div>;
};

/**
 * Guards a route against the plugin's requiredGroups, honouring the host's auth config
 * (AuthConfig). See resolveRouteAccess for the decision table. Key point: when the host
 * runs its own login landing (autoLogin=false), an unauthenticated user can still render
 * PUBLIC routes (no requiredGroups) — e.g. the login page — instead of getting a blank
 * screen; guarded routes are sent to `loginPath` with a `?returnTo=`.
 */
const RouteGuard: React.FC<{
  requiredGroups: string[];
  children: React.ReactNode;
}> = ({ requiredGroups, children }) => {
  const { user, isAuthenticated, state } = useAuth();
  const { autoLogin, loginPath: configuredLoginPath } = useContext(AuthConfigContext);
  // When autoLogin=false the built-in landing defaults to '/', so we always have
  // a valid login destination — even when loginPath wasn't explicitly set.
  const loginPath = configuredLoginPath ?? (autoLogin ? undefined : '/');
  const location = useLocation();

  const access = resolveRouteAccess({
    state,
    isAuthenticated,
    userGroups: user?.groups ?? [],
    requiredGroups,
    autoLogin,
    hasLoginPath: !!loginPath,
  });

  if (access === 'blank') return null;

  if (access === 'redirect-login') {
    const returnTo = `${location.pathname}${location.search}${location.hash}`;
    const to = `${loginPath}?returnTo=${encodeURIComponent(returnTo)}`;
    return <Navigate to={to} replace />;
  }

  if (access === 'forbidden') {
    return (
      <div style={{ padding: 24 }}>
        <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 8, color: 'var(--riai-text-primary)' }}>
          Access denied
        </h2>
        <p style={{ fontSize: 14, color: 'var(--riai-text-secondary)' }}>
          You do not have the required permissions to view this page.
        </p>
      </div>
    );
  }

  return <>{children}</>;
};

/**
 * Assembles the full React Router route tree from all registered plugin
 * manifests plus the shell's own routes.
 *
 * Split into two groups:
 * - Layout routes: render inside the shell chrome (sidebar + header visible).
 * - Bypass routes: render full-screen, no shell chrome (bypassLayout: true).
 *
 * Each plugin route is wrapped in a GuestErrorBoundary so that a render error
 * inside a plugin never white-screens the whole application, and a RouteGuard
 * that enforces the plugin's requiredGroups access control.
 *
 * Guests never edit this file — they contribute a RouteManifest via PluginModule.
 *
 * Props:
 *   layout — the chrome component to use as the layout route element.
 *            Defaults to the built-in Canvas Layout (sidebar + header).
 *            Pass your own React component to use a completely different chrome —
 *            it must render <Outlet /> where plugin pages should appear.
 *            This is the primary extension point for using @riai/canvas-shell in a
 *            different project with a different visual shell.
 */
/** Props for AppRoutes — pass `layout` to swap out the shell chrome. */
export interface AppRoutesProps {
  /**
   * The chrome component rendered as the layout route element.
   * Must render `<Outlet />` where plugin pages should appear.
   * Defaults to the built-in Canvas sidebar + header layout.
   */
  layout?: React.ComponentType;
  /**
   * Page rendered for routes that don't match anything (404). Rendered inside the
   * layout (chrome stays visible). Defaults to the built-in Canvas NotFound.
   */
  notFound?: React.ComponentType;
  /**
   * Page shown when an uncaught error escapes a plugin's own boundary (e.g. in the
   * layout or a shell route). Defaults to the built-in Canvas error page.
   */
  errorPage?: React.ComponentType<ErrorPageProps>;
}

/**
 * Decides which built-in routes AppRoutes should render, given the set of paths
 * claimed by plugin route manifests.
 *
 * The built-in home (`/`), profile (`/profile`), and 404 (`*`) are DEFAULTS — a plugin
 * route may take any of them over. This lets a consumer ship its own home / 404, or
 * mount a whole legacy app as a single catch-all plugin that owns the entire path space
 * (without this, the shell rendered ShellHome at `/` and NotFound at `*` unconditionally,
 * colliding with such a plugin). Rules:
 *   - a plugin route at `/`        → suppresses the built-in home
 *   - a plugin route at `/profile` → suppresses the built-in profile
 *   - a plugin route at `*`        → suppresses the built-in 404 AND the built-in home +
 *                                    profile (a catch-all owns root too; keeping the
 *                                    defaults would shadow the plugin's own `/`).
 *
 * Exported for unit testing.
 */
export function computeBuiltinVisibility(claimedPaths: Set<string>): {
  showHome: boolean;
  showProfile: boolean;
  showNotFound: boolean;
} {
  const hasCatchAll = claimedPaths.has('*');
  return {
    showHome: !claimedPaths.has(ROUTE_PATHS.HOME) && !hasCatchAll,
    showProfile: !claimedPaths.has(ROUTE_PATHS.PROFILE) && !hasCatchAll,
    showNotFound: !hasCatchAll,
  };
}

/**
 * Thin wrapper rendered when the built-in landing is active.
 * Reads `?returnTo=` from the URL (put there by RouteGuard) so after login
 * the user lands back on the page they tried to access. Falls back to
 * `successPath` when there is no returnTo param.
 */
const BuiltinLandingRoute: React.FC<{ successPath: string }> = ({ successPath }) => {
  const [searchParams] = useSearchParams();
  const encoded = searchParams.get('returnTo');
  const redirectTo = encoded ? decodeURIComponent(encoded) : successPath;
  return <CanvasLandingPage redirectTo={redirectTo} />;
};

export const AppRoutes: React.FC<AppRoutesProps> = ({
  layout: LayoutComponent = Layout,
  notFound: NotFoundComponent = NotFound,
  errorPage: ErrorPageComponent = DefaultErrorPage,
}) => {
  const { autoLogin, loginPath: configuredLoginPath, successPath: configuredSuccessPath } =
    useContext(AuthConfigContext);

  const allPlugins = pluginRegistry
    .getAllPlugins()
    .filter((p) => p.isLoaded && p.module?.routeManifest);

  // Prefix a route path with the plugin's declared basePath.
  // e.g. basePath='/ump' + path='home' → 'ump/home' (React Router matches /ump/home).
  // Plugins that omit basePath or use '/' stay at the root level.
  //
  // Absolute route paths (starting with '/') already include the basePath — strip the
  // leading slash so React Router resolves them relative to the layout root without
  // doubling the prefix (e.g. basePath='/home/dashboard' + path='/home/dashboard'
  // should produce 'home/dashboard', not 'home/dashboard/home/dashboard').
  function withBase(basePath: string | null | undefined, routePath: string): string {
    if (!basePath || basePath === '/') return routePath;
    if (routePath.startsWith('/')) return routePath.slice(1);
    const base = basePath.replace(/^\/+|\/+$/g, '');
    return base ? `${base}/${routePath}` : routePath;
  }

  const layoutEntries = allPlugins.flatMap((p) => {
    const manifest = p.module!.routeManifest!;
    return manifest.routes
      .filter((r) => !r.bypassLayout)
      .map((r) => ({
        route: { ...r, path: withBase(manifest.basePath, r.path) },
        themeTokens: p.module!.themeTokens,
        pluginId: p.config.id,
      }));
  });

  const bypassEntries = allPlugins.flatMap((p) => {
    const manifest = p.module!.routeManifest!;
    return manifest.routes
      .filter((r) => r.bypassLayout)
      .map((r) => ({
        route: { ...r, path: withBase(manifest.basePath, r.path) },
        themeTokens: p.module!.themeTokens,
        pluginId: p.config.id,
      }));
  });

  const claimedPaths = new Set<string>(
    [...layoutEntries, ...bypassEntries].map((e) => e.route.path),
  );

  // ── Built-in landing ──────────────────────────────────────────────────────
  // When autoLogin=false the shell automatically mounts CanvasLandingPage as a
  // bypass (full-screen, no chrome) route at loginPath (default '/') UNLESS a
  // plugin has already claimed that path — in which case the plugin wins.
  const landingPath = configuredLoginPath ?? '/';
  const showBuiltinLanding = !autoLogin && !claimedPaths.has(landingPath);

  // After a successful login, where to send the user when there is no ?returnTo.
  // Prefer explicit config → first non-root plugin path → landingPath itself
  // (which won't loop because CanvasLandingPage only redirects while not authenticated).
  const allPluginPaths = [...layoutEntries, ...bypassEntries]
    .map((e) => e.route.path)
    .filter((p) => p !== landingPath && p !== '*');
  const firstPluginPath = allPluginPaths[0];
  const successPath = configuredSuccessPath ?? firstPluginPath ?? landingPath;

  const { showHome: rawShowHome, showProfile, showNotFound } = computeBuiltinVisibility(claimedPaths);
  // Suppress the built-in shell home if the landing occupies the same path
  const showHome = rawShowHome && !(showBuiltinLanding && landingPath === ROUTE_PATHS.HOME);

  return (
    <ErrorBoundary fallback={ErrorPageComponent}>
    <Routes>
      {/* Layout routes — sidebar + header always visible */}
      <Route element={<LayoutComponent />}>
        {showHome && (
          <Route
            path={ROUTE_PATHS.HOME}
            element={
              <PageLayout variant="centered">
                <ShellHome />
              </PageLayout>
            }
          />
        )}
        {showProfile && (
          <Route
            path={ROUTE_PATHS.PROFILE}
            element={
              <PageLayout>
                <UserProfilePage />
              </PageLayout>
            }
          />
        )}
        {layoutEntries.map(({ route, themeTokens, pluginId }) => (
          <Route
            key={route.path}
            path={route.path}
            element={
              <GuestErrorBoundary pluginId={pluginId}>
                {/* PageLayout wraps the guard so EVERY state (page, access-denied,
                    loading) renders inside the route's content-layout variant —
                    e.g. access-denied still shows in the white 'standard' card
                    rather than raw/full-screen. Default variant is 'standard'. */}
                <PageLayout variant={route.layout}>
                  <RouteGuard requiredGroups={route.requiredGroups ?? []}>
                    <PluginScopeWrapper Component={route.component} themeTokens={themeTokens} />
                  </RouteGuard>
                </PageLayout>
              </GuestErrorBoundary>
            }
          />
        ))}
        {/* 404 — any unmatched route, rendered inside the layout chrome.
            Suppressed when a plugin provides its own `*` catch-all. */}
        {showNotFound && (
          <Route
            path="*"
            element={
              <PageLayout>
                <NotFoundComponent />
              </PageLayout>
            }
          />
        )}
      </Route>

      {/* Bypass routes — full-screen, no shell chrome (e.g. UMP-Brief standalone pages) */}
      {bypassEntries.map(({ route, themeTokens, pluginId }) => (
        <Route
          key={route.path}
          path={route.path}
          element={
            <GuestErrorBoundary pluginId={pluginId}>
              <RouteGuard requiredGroups={route.requiredGroups ?? []}>
                <PluginScopeWrapper Component={route.component} themeTokens={themeTokens} />
              </RouteGuard>
            </GuestErrorBoundary>
          }
        />
      ))}

      {/* Built-in landing — only when autoLogin=false and no plugin claimed the loginPath.
          Full-screen (bypass). Unauthenticated: shows the splash. Authenticated: redirects
          to ?returnTo or successPath immediately, so it never loops. */}
      {showBuiltinLanding && (
        <Route
          path={landingPath}
          element={
            <React.Suspense fallback={null}>
              <BuiltinLandingRoute successPath={successPath} />
            </React.Suspense>
          }
        />
      )}
    </Routes>
    </ErrorBoundary>
  );
};
