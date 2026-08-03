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
import { LocalePreferenceBridge } from './components/LocalePreferenceBridge';
import {
  createOrUpdateCurrentUser,
  getCurrentAuthenticatedUser,
} from './api/users';
import {
  activateLocalisationLocale,
  applyInitialLocalePreference,
  reportInitialLocaleFailure,
  syncLocalisationResources,
} from './api/localisation';
import FloatingVideoPreview from '../../web/src/components/FloatingVideoPreview';

registerPlugins(pluginRegistry);

function handleAuthenticated() {
  void Promise.allSettled([
    createOrUpdateCurrentUser(),
    getCurrentAuthenticatedUser(),
    syncLocalisationResources(),
  ]).then(([userSyncResult, authMeResult, localisationResult]) => {
    if (userSyncResult.status === 'rejected') {
      console.warn('[Auth] Failed to sync user:', userSyncResult.reason);
    }
    if (authMeResult.status === 'rejected') {
      console.warn('[Auth] Failed to load current user:', authMeResult.reason);
    }
    if (localisationResult.status === 'rejected') {
      console.warn(
        '[i18n] Failed to sync localisation resources:',
        localisationResult.reason,
      );
      reportInitialLocaleFailure(localisationResult.reason);
    } else {
      const selectedLocale = applyInitialLocalePreference(
        authMeResult.status === 'fulfilled'
          ? authMeResult.value?.preferred_language
          : null,
        localisationResult.value,
      );
      void activateLocalisationLocale(
        selectedLocale,
        localisationResult.value,
      ).catch((error) => {
        console.warn('[i18n] Failed to activate initial locale:', error);
        reportInitialLocaleFailure(error);
      });
    }
  });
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
        auth={{
          autoLogin: false,
          loginPath: '/',
          onAuthenticated: handleAuthenticated,
        }}
      >
        <CanvasAuthBridge />
        <LocalePreferenceBridge />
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
