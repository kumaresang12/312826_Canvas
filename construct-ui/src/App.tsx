// construct-ui hosts the Canvas shell. The old `web` product is registered as a single
// catch-all plugin (packages/legacy) that owns the whole path space for now; pages are
// extracted into standalone @riai/canvas-* plugins over time (strangler — see
// spec/canvas-riai-separation-plan.md). registerPlugins auto-discovers packages/*.
import '@riai/canvas-ui/tokens';
import { useCallback, useMemo, useState } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { AppRoutes, CanvasProvider, DevPanel, pluginRegistry } from '@riai/canvas-shell';
import type { ShellI18nConfig } from '@riai/canvas-shell';
import { ThemeProvider } from '@riai/canvas-ui';
import { registerPlugins } from './plugins';
import { AppLayout } from './components/AppLayout';
import { CanvasAuthBridge } from './components/CanvasAuthBridge';
import { createOrUpdateCurrentUser } from './api/users';
import { fetchLocalisationManifest, buildLanguageOptions } from './api/localisation';
import type { LanguageOption } from './api/localisation';
import { useLanguageStore } from './shared/stores/languageStore';

// ShellI18nConfig.languages ships in @riai/canvas-shell ≥0.6.0-alpha.3.
// The alias lets this file compile before the TS server picks up the new package types.
type I18nConfig = ShellI18nConfig & { languages?: LanguageOption[] };
import { RiaiSidebarAdapter } from './sidebar/RiaiSidebarAdapter';
import { getApiBaseUrl } from './api/getApiBaseUrl';
import { getAssetUrl } from './assets/publicAssets';
import { useChatSyncStore } from './shared/stores/chatSyncStore';
import FloatingVideoPreview from '../../web/src/components/FloatingVideoPreview';
import { PlaygroundTabNavigateProvider } from '../packages/legacy/src/shims/navigation/PlaygroundTabNavigateProvider';
import { PlaygroundSessionPathSync } from '../packages/legacy/src/shims/navigation/PlaygroundSessionPathSync';
import { PlaygroundSessionStateSync } from '../packages/legacy/src/shims/navigation/PlaygroundSessionStateSync';
import { DraftChatIntentSync } from '../packages/legacy/src/shims/navigation/DraftChatIntentSync';
import { ShellChatTitleSync } from './components/ShellChatTitleSync';
import { alignThemeModeStorage } from './theme/alignThemeModeStorage';

registerPlugins(pluginRegistry);

// Pair shell (`app-mode`) + legacy (`app-theme-mode`) before either ThemeProvider
// reads localStorage — avoids hybrid chrome/content after sidebar migration.
alignThemeModeStorage();

// Resolve BFF base from runtime config.js (__CANVAS_CONFIG__) in prod, or Vite env in local
// dev. Empty base → relative /v1/* (Vite proxy locally). Never use bare import.meta.env in
// prod — those keys are empty in the built image and produce /v1/... 404s on canvas-web.
const sidebarBaseUrl =
  import.meta.env.DEV && import.meta.env.VITE_CANVAS_AUTH !== 'bff-cookie'
    ? ''
    : getApiBaseUrl();
const sidebarAdapter = new RiaiSidebarAdapter({
  baseUrl: sidebarBaseUrl,
  // Wire sidebar mutations to chatSyncStore for tab sync
  onChatRenamed: (chatId, title) => useChatSyncStore.getState().setTitle(chatId, title),
  onChatDeleted: (chatId) => useChatSyncStore.getState().markDeleted(chatId),
});

// Stable module-level config objects — avoid inline literals in JSX props which
// would create new object references every render and break CanvasProvider's memoization.
const SIDEBAR_CONFIG = {
  adapter: sidebarAdapter,
  sections: { favorites: false },          // favorites is a nav link in RIAI, not a data section
} as const;

const BASE_AUTH = { autoLogin: false, loginPath: '/' } as const;

// Explicit logo URLs with host BASE_URL — belt-and-suspenders with canvasUiAssetsShim
// (published @riai/canvas-ui bakes BASE_URL to "/" which 404s under /riai/canvas-web/).
const BRANDING_CONFIG = {
  appName: 'Reinvention AI',
  support: { href: '/home/support' },
  logo: {
    lightSrc: getAssetUrl('images/re-ai-full-logo.svg'),
    darkSrc: getAssetUrl('images/re-ai-full-logo-dark.svg'),
  },
} as const;

const showDevPanel = import.meta.env.DEV && import.meta.env.VITE_CANVAS_DEVPANEL !== 'false';

// Vite sets BASE_URL from the `base` config option (driven by VITE_BASE_PATH env var).
// Strip the trailing slash React Router doesn't want; leave undefined when at root.
const baseUrl = import.meta.env.BASE_URL ?? '/';
const routerBasename = baseUrl === '/' ? undefined : baseUrl.replace(/\/$/, '');

export function App() {
  console.log('[App] routerBasename:', routerBasename, 'showDevPanel:', showDevPanel);

  // Starts empty — uses the framework's built-in English instance.
  // Populated after auth with languages from the manifest API.
  const [i18nConfig, setI18nConfig] = useState<I18nConfig>({});

  // Stable callback — setI18nConfig never changes identity.
  const onAuthenticated = useCallback(() => {
    void createOrUpdateCurrentUser().catch((err) =>
      console.warn('[Auth] Failed to sync user:', err),
    );
    void fetchLocalisationManifest()
      .then((manifest) => {
        const options = buildLanguageOptions(manifest);
        setI18nConfig({ languages: options });
        useLanguageStore.getState().setOptions(options);
      })
      .catch((err) => console.warn('[i18n] Manifest unavailable, English only.', err));
  }, []);

  const authConfig = useMemo(
    () => ({ ...BASE_AUTH, onAuthenticated }),
    [onAuthenticated],
  );

  return (
    <ThemeProvider initialTheme="reinvention" initialMode="light">
      {/* auth: don't auto-bounce to SSO — let the legacy app show its own "Login with SSO"
          landing (like-for-like with the old web app). Public routes render unauthenticated;
          guarded routes go to loginPath ('/', the landing) with ?returnTo=. The shell still
          owns auth (BffCookieAdapter); the landing's button calls login(). */}
      <CanvasProvider
        branding={BRANDING_CONFIG}
        splash={<></>}
        auth={authConfig}
        sidebar={SIDEBAR_CONFIG}
        i18nConfig={i18nConfig}
      >
        <CanvasAuthBridge />
        <FloatingVideoPreview />
        <BrowserRouter basename={routerBasename}>
          {/* Rewrites JourneyPage / legacy bare `/playground` + sessionId navigations
              so shell tabs and Canvas stay on the correct chat (esp. ServiceNow). */}
          <PlaygroundTabNavigateProvider>
            <PlaygroundSessionPathSync />
            <PlaygroundSessionStateSync />
            <DraftChatIntentSync />
            <ShellChatTitleSync />
            {/* The legacy plugin's catch-all `*` route currently owns the whole space
                (bypassLayout — it brings its own chrome). As pages become real plugins,
                their specific paths win over `*` and start rendering inside this shell. */}
            <AppRoutes layout={AppLayout} />
            {showDevPanel && <DevPanel />}
          </PlaygroundTabNavigateProvider>
        </BrowserRouter>
      </CanvasProvider>
    </ThemeProvider>
  );
}
