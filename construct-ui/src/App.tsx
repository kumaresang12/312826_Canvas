// construct-ui hosts the Canvas shell. The old `web` product is registered as a single
// catch-all plugin (packages/legacy) that owns the whole path space for now; pages are
// extracted into standalone @riai/canvas-* plugins over time (strangler — see
// spec/canvas-riai-separation-plan.md). registerPlugins auto-discovers packages/*.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BrowserRouter } from 'react-router-dom';
import {
  AppRoutes,
  CanvasProvider,
  DevPanel,
  NotificationConfigProvider,
  pluginRegistry,
  useRiaiNotificationAdapter,
} from '@riai/canvas-shell';
import type { NotificationAdapter } from '@riai/canvas-contracts';
import type { NotificationConfig } from '@riai/canvas-shell';
import { ThemeProvider } from '@riai/canvas-ui';
import { registerPlugins } from './plugins';
import { AppLayout } from './components/AppLayout';
import { AppNotificationCenter } from './components/AppNotificationCenter';
import { CanvasAuthBridge } from './components/CanvasAuthBridge';
import { createOrUpdateCurrentUser } from './api/users';
import { RiaiSidebarAdapter } from './sidebar/RiaiSidebarAdapter';

registerPlugins(pluginRegistry);

function handleAuthenticated() {
  void createOrUpdateCurrentUser().catch((err) =>
    console.warn('[Auth] Failed to sync user:', err),
  );
}

// ─── Notification config ──────────────────────────────────────────────────────
// getAuthToken returns null in production (BFF-cookie auth; cookie travels with
// credentials:'include' automatically). In dev offline mode the adapter issues a
// real token, but the notification API calls are proxied via Vite anyway, so we
// can leave getAuthToken returning null for now and revisit in N4.
// mock:true until VITE_NOTIFICATION_API_URL is set; this renders mock data in
// the panel so the UI is testable without a running backend.
const NOTIFICATION_CONFIG: NotificationConfig = {
  apiBaseUrl: import.meta.env.VITE_NOTIFICATION_API_URL,
  wsUrl: import.meta.env.VITE_NOTIFICATION_WS_URL,
  getAuthToken: () => null,
  mock: !import.meta.env.VITE_NOTIFICATION_API_URL,
  navigateToTask: (chatId) => {
    window.location.assign(`/playground/${chatId}`);
  },
};

/** Mounts inside CanvasProvider (needs AuthProvider context for useRiaiNotificationAdapter).
 *  Lifts the reactive adapter up to App so it can be threaded into branding.notifications. */
function NotificationAdapterBridge({
  onAdapter,
}: {
  onAdapter: (a: NotificationAdapter) => void;
}) {
  const adapter = useRiaiNotificationAdapter();
  useEffect(() => {
    onAdapter(adapter);
  }, [adapter, onAdapter]);
  return null;
}

// ─── Sidebar + auth config ─────────────────────────────────────────────────────
// In dev + offline mode: '' → requests go through the Vite proxy (/v1 → VITE_API_PROXY_TARGET).
// In dev + bff-cookie mode: use VITE_CANVAS_API_URL so sidebar calls go to the same origin
// as the auth call. The BFF session cookie is scoped to that origin, not to localhost — so
// proxying the sidebar calls would strip the cookie and get 401s.
// In prod: VITE_API_BASE_URL is the same-origin BFF (no CORS needed).
const devBase =
  import.meta.env.VITE_CANVAS_AUTH === 'bff-cookie'
    ? (import.meta.env.VITE_CANVAS_API_URL ?? '')
    : '';
const sidebarAdapter = new RiaiSidebarAdapter(
  import.meta.env.DEV ? devBase : (import.meta.env.VITE_API_BASE_URL ?? ''),
);

// Stable module-level config objects — avoid inline literals in JSX props which
// would create new object references every render and break CanvasProvider's memoization.
const SIDEBAR_CONFIG = {
  adapter: sidebarAdapter,
  sections: { favorites: false },          // favorites is a nav link in RIAI, not a data section
} as const;

const AUTH_CONFIG = {
  autoLogin: false,
  loginPath: '/',
  onAuthenticated: handleAuthenticated,
} as const;

const showDevPanel = import.meta.env.DEV && import.meta.env.VITE_CANVAS_DEVPANEL !== 'false';

// Feature flag — spec/notifications-migration.md §7.4.
// false (default): shell bell stays inert; legacy Header.tsx bell + AppShell
//   NotificationCenter serve via shim (unchanged UX). The store is still
//   initialised by NotificationAdapterBridge so the shimmed panel loads data.
// true: shell bell gets the live adapter (badge + toggle). Flip to true once
//   RiaiNotificationPanel migration (N3) is complete and parity is confirmed.
const NEW_NOTIFICATIONS = import.meta.env.VITE_NEW_NOTIFICATIONS === 'true';

// Vite sets BASE_URL from the `base` config option (driven by VITE_BASE_PATH env var).
// Strip the trailing slash React Router doesn't want; leave undefined when at root.
const baseUrl = import.meta.env.BASE_URL ?? '/';
const routerBasename = baseUrl === '/' ? undefined : baseUrl.replace(/\/$/, '');

export function App() {
  console.log('[App] routerBasename:', routerBasename, 'showDevPanel:', showDevPanel);

  // Lifted from NotificationAdapterBridge below — set once the bridge mounts inside
  // CanvasProvider (where AuthProvider context is available).
  const [notifAdapter, setNotifAdapter] = useState<NotificationAdapter | undefined>();

  // Stable setter so NotificationAdapterBridge's useEffect dep array doesn't flap.
  const handleAdapter = useCallback((a: NotificationAdapter) => setNotifAdapter(a), []);

  // Branding object: stable unless notifAdapter changes (avoids BrandingContext churn).
  // Shell bell only receives the live adapter when VITE_NEW_NOTIFICATIONS=true.
  // With the flag off the bell stays inert; legacy Header.tsx bell drives the panel.
  const branding = useMemo(
    () => ({
      appName: 'Reinvention AI',
      support: { href: '/home/support' },
      notifications: NEW_NOTIFICATIONS ? notifAdapter : undefined,
    }),
    [notifAdapter],
  );

  return (
    <ThemeProvider initialTenant="default" initialMode="light">
      {/* NotificationConfigProvider wraps CanvasProvider so the shell's notification
          hooks (useNotificationConfig, useNotificationRealtime) have config in context.
          getAuthToken returns null in BFF-cookie mode (cookie handles auth automatically).
          mock:true unless VITE_NOTIFICATION_API_URL is set. */}
      <NotificationConfigProvider config={NOTIFICATION_CONFIG}>
        {/* auth: don't auto-bounce to SSO — let the legacy app show its own "Login with SSO"
            landing (like-for-like with the old web app). Public routes render unauthenticated;
            guarded routes go to loginPath ('/', the landing) with ?returnTo=. The shell still
            owns auth (BffCookieAdapter); the landing's button calls login(). */}
        <CanvasProvider
          branding={branding}
          splash={<></>}
          auth={AUTH_CONFIG}
          sidebar={SIDEBAR_CONFIG}
        >
          {/* Bridge: calls useRiaiNotificationAdapter() (needs AuthProvider context) and
              lifts the reactive adapter up so branding.notifications stays live. */}
          <NotificationAdapterBridge onAdapter={handleAdapter} />
          <AppNotificationCenter />
          <CanvasAuthBridge />
          <BrowserRouter basename={routerBasename}>
            {/* The legacy plugin's catch-all `*` route currently owns the whole space
                (bypassLayout — it brings its own chrome). As pages become real plugins,
                their specific paths win over `*` and start rendering inside this shell. */}
            <AppRoutes layout={AppLayout} />
            {showDevPanel && <DevPanel />}
          </BrowserRouter>
        </CanvasProvider>
      </NotificationConfigProvider>
    </ThemeProvider>
  );
}
