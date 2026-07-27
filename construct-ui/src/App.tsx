// construct-ui hosts the Canvas shell. The old `web` product is registered as a single
// catch-all plugin (packages/legacy) that owns the whole path space for now; pages are
// extracted into standalone @riai/canvas-* plugins over time (strangler — see
// spec/canvas-riai-separation-plan.md). registerPlugins auto-discovers packages/*.
import { BrowserRouter } from 'react-router-dom';
import { AppRoutes, CanvasProvider, DevPanel, pluginRegistry } from '@riai/canvas-shell';
import { ThemeProvider } from '@riai/canvas-ui';
import { registerPlugins } from './plugins';
import { AppLayout } from './components/AppLayout';
import { CanvasAuthBridge } from './components/CanvasAuthBridge';
import { createOrUpdateCurrentUser } from './api/users';
import FloatingVideoPreview from '../../web/src/components/FloatingVideoPreview';
import { initializeWorkspaceAccess } from '../../web/src/workspace/workspaceAccess';

registerPlugins(pluginRegistry);

function handleAuthenticated() {
  void createOrUpdateCurrentUser().catch((err) =>
    console.warn('[Auth] Failed to sync user:', err),
  );
  void initializeWorkspaceAccess().catch((err) =>
    console.warn('[Workspace] Failed to initialize workspace access after login:', err),
  );
}

const showDevPanel = import.meta.env.DEV && import.meta.env.VITE_CANVAS_DEVPANEL !== 'false';

// Vite sets BASE_URL from the `base` config option (driven by VITE_BASE_PATH env var).
// Strip the trailing slash React Router doesn't want; leave undefined when at root.
const baseUrl = import.meta.env.BASE_URL ?? '/';
const routerBasename = baseUrl === '/' ? undefined : baseUrl.replace(/\/$/, '');

export function App() {
  console.log('[App] routerBasename:', routerBasename, 'showDevPanel:', showDevPanel);
  return (
    <ThemeProvider initialTheme="reinvention" initialMode="light">
      {/* auth: don't auto-bounce to SSO — let the legacy app show its own "Login with SSO"
          landing (like-for-like with the old web app). Public routes render unauthenticated;
          guarded routes go to loginPath ('/', the landing) with ?returnTo=. The shell still
          owns auth (BffCookieAdapter); the landing's button calls login(). */}
      <CanvasProvider
        branding={{ appName: 'Reinvention AI' }}
        splash={<></>}
        init={async () => {
          await initializeWorkspaceAccess().catch((err) => {
            console.warn('[Workspace] Failed to initialize workspace access during app init:', err);
          });
        }}
        auth={{
          autoLogin: false,
          loginPath: '/',
          onAuthenticated: handleAuthenticated,
        }}
      >
        <CanvasAuthBridge />
        <FloatingVideoPreview />
        <BrowserRouter basename={routerBasename}>
          {/* The legacy plugin's catch-all `*` route currently owns the whole space
              (bypassLayout — it brings its own chrome). As pages become real plugins,
              their specific paths win over `*` and start rendering inside this shell. */}
          <AppRoutes layout={AppLayout} />
          {showDevPanel && <DevPanel />}
        </BrowserRouter>
      </CanvasProvider>
    </ThemeProvider>
  );
}
