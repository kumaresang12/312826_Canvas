// construct-ui hosts the Canvas shell. The old `web` product is registered as a single
// catch-all plugin (packages/legacy) that owns the whole path space for now; pages are
// extracted into standalone @riai/canvas-* plugins over time (strangler — see
// spec/canvas-riai-separation-plan.md). registerPlugins auto-discovers packages/*.
import '@riai/canvas-ui/tokens';
import { BrowserRouter } from 'react-router-dom';
import {
  AppRoutes,
  CanvasProvider,
  createProjectsPlugin,
  DevPanel,
  pluginRegistry,
  projects,
  sidebar,
} from '@riai/canvas-shell';
import { ThemeProvider } from '@riai/canvas-ui';
import { registerPlugins } from './plugins';
import { AppLayout } from './components/AppLayout';
import { CanvasAuthBridge } from './components/CanvasAuthBridge';
import { createOrUpdateCurrentUser } from './api/users';
import { RiaiSidebarAdapter } from './sidebar/RiaiSidebarAdapter';
import { useChatSyncStore } from './shared/stores/chatSyncStore';
import FloatingVideoPreview from '../../web/src/components/FloatingVideoPreview';
import { PlaygroundTabNavigateProvider } from '../packages/legacy/src/shims/navigation/PlaygroundTabNavigateProvider';
import { DraftChatIntentSync } from '../packages/legacy/src/shims/navigation/DraftChatIntentSync';

registerPlugins(pluginRegistry);

function handleAuthenticated() {
  void createOrUpdateCurrentUser().catch((err) =>
    console.warn('[Auth] Failed to sync user:', err),
  );
}

// In dev + offline mode: '' → requests go through the Vite proxy (/v1 → VITE_API_PROXY_TARGET).
// In dev + bff-cookie mode: use VITE_CANVAS_API_URL so sidebar calls go to the same origin
// as the auth call. The BFF session cookie is scoped to that origin, not to localhost — so
// proxying the sidebar calls would strip the cookie and get 401s.
// In prod: VITE_API_BASE_URL is the same-origin BFF (no CORS needed).
const devBase =
  import.meta.env.VITE_CANVAS_AUTH === 'bff-cookie'
    ? (import.meta.env.VITE_CANVAS_API_URL ?? '')
    : '';
const apiBaseUrl = import.meta.env.DEV ? devBase : (import.meta.env.VITE_API_BASE_URL ?? '');

// Sidebar keeps a custom adapter — it carries product-specific tab-sync callbacks
// (onChatRenamed/onChatDeleted). Projects needs no custom adapter: the framework's
// default PlatformProjectAdapter honours VITE_CANVAS_API_URL, so projects() just works.
const sidebarAdapter = new RiaiSidebarAdapter({
  baseUrl: apiBaseUrl,
  onChatRenamed: (chatId, title) => useChatSyncStore.getState().setTitle(chatId, title),
  onChatDeleted: (chatId) => useChatSyncStore.getState().markDeleted(chatId),
});

// Stable module-level config objects — avoid inline literals in JSX props which
// would create new object references every render and break CanvasProvider's memoization.
const SIDEBAR_CONFIG = {
  adapter: sidebarAdapter,
  sections: { favorites: false }, // favorites is a nav link in RIAI, not a data section
} as const;

// Data capabilities the shell mounts. `projects()` uses the framework default adapter
// (shared /v1/projects BFF) — no RIAI-specific adapter needed.
const CAPABILITIES = [sidebar(SIDEBAR_CONFIG), projects()];

// Mount the Framework projects plugin at /home/projects (RIAI's route convention);
// its specific routes beat the legacy catch-all and render via the shell.
const projectsPlugin = createProjectsPlugin({ basePath: '/home/projects' });
pluginRegistry.registerStatic(
  {
    id: projectsPlugin.id,
    name: 'Projects',
    version: '0.0.1',
    metadata: { author: 'RIAI Canvas', description: 'Framework projects plugin' },
  },
  projectsPlugin,
);

const AUTH_CONFIG = {
  autoLogin: false,
  loginPath: '/',
  onAuthenticated: handleAuthenticated,
} as const;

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
        branding={{ appName: 'Reinvention AI', support: { href: '/home/support' } }}
        splash={<></>}
        auth={AUTH_CONFIG}
        capabilities={CAPABILITIES}
      >
        <CanvasAuthBridge />
        <FloatingVideoPreview />
        <BrowserRouter basename={routerBasename}>
          {/* Rewrites JourneyPage / legacy bare `/playground` + sessionId navigations
              so shell tabs and Canvas stay on the correct chat (esp. ServiceNow). */}
          <PlaygroundTabNavigateProvider>
            <DraftChatIntentSync />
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
