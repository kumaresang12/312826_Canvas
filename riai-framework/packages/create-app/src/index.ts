#!/usr/bin/env tsx
/**
 * @riai/canvas-create-app
 *
 * Scaffold a new Canvas shell application.
 * Exports buildAppFiles() + scaffoldApp() for programmatic use by @riai/canvas-cli.
 */

import { mkdirSync, writeFileSync, existsSync, readdirSync, readFileSync } from 'fs';
import { join, resolve } from 'path';
import { fileURLToPath } from 'url';

// ─── core: build the file map ─────────────────────────────────────────────────

/**
 * Returns the full file-content map for a Canvas shell app.
 *
 * @param appName      Directory / package name (e.g. "ump-app")
 * @param canvasRef    Version ref for @riai/canvas-* deps. Use 'workspace:*' inside
 *                     a pnpm workspace, or a semver range when packages are published.
 * @param viteAliases  Optional indented lines to inject into vite resolve.alias.
 *                     Provide when canvas packages must be resolved from source
 *                     (e.g. workspace where canvas/ lives alongside packages/).
 */
export function buildAppFiles(
  appName: string,
  canvasRef: string,
  viteAliases?: string,
): Record<string, string> {
  const appTitle = appName
    .split(/[-_]/)
    .map((w: string) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

  // Consumer-facing docs — the single source lives in ../templates/docs and is
  // copied into every app's docs/ with placeholders substituted. See
  // templates/README.md.
  const docFiles: Record<string, string> = {};
  const docsTemplateDir = resolve(fileURLToPath(new URL('.', import.meta.url)), '../templates/docs');
  if (existsSync(docsTemplateDir)) {
    for (const f of readdirSync(docsTemplateDir)) {
      if (!f.endsWith('.md')) continue;
      docFiles[`docs/${f}`] = readFileSync(join(docsTemplateDir, f), 'utf8')
        .replace(/\{\{APP_TITLE\}\}/g, appTitle)
        .replace(/\{\{APP_NAME\}\}/g, appName);
    }
  }

  // Public assets — logo images required by LogoImage (defaults to RIAI wordmark).
  // Consumers replace these with their own branding; having them present prevents
  // broken-image placeholders on first boot.
  const publicAssets: Record<string, string> = {};
  const publicTemplateDir = resolve(fileURLToPath(new URL('.', import.meta.url)), '../templates/public');
  if (existsSync(publicTemplateDir)) {
    for (const subfolder of readdirSync(publicTemplateDir)) {
      const subDir = join(publicTemplateDir, subfolder);
      if (!existsSync(subDir)) continue;
      for (const f of readdirSync(subDir)) {
        publicAssets[`public/${subfolder}/${f}`] = readFileSync(join(subDir, f), 'utf8');
      }
    }
  }

  // Plugin code-splitting (lazy pages):
  //   - A plugin's manifest (index.tsx — routes, navLabel, componentOverrides,
  //     themeTokens) is loaded eagerly at boot, so global overrides apply
  //     immediately. Its page components are React.lazy → Vite code-splits them
  //     into their own async chunks automatically.
  //   - manifest: emits dist/.vite/manifest.json so the bundle-stats script can
  //     name each plugin's chunk "plugin-<id>" and the DevPanel can show its size.
  //   - modulePreload: false → lazy plugin pages download only when navigated to
  //     (role-gated plugins are never fetched by users who can't reach them).
  const buildBlock = `    build: {
      manifest: true,
      modulePreload: false,
    },`;

  // Dev tool: a build plugin that records how many bytes of each chunk come from
  // the framework vs React vs your own code, so the DevPanel can break down the
  // "app" chunk. Writes dist/.vite/module-buckets.json (read by bundle-stats.mjs).
  const bucketsPlugin = `function bundleBuckets() {
  function classify(id) {
    if (id.includes('/canvas/packages/') || id.includes('node_modules/@riai/canvas-')) return 'canvas (framework)';
    if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/') || id.includes('react/jsx-runtime') || id.includes('node_modules/scheduler')) return 'react';
    if (id.includes('-plugin/')) return 'plugins';
    if (id.includes('node_modules')) return 'vendor';
    return 'your app';
  }
  return {
    name: 'canvas-bundle-buckets',
    generateBundle(_options, bundle) {
      const out = {};
      for (const [file, chunk] of Object.entries(bundle)) {
        if (chunk.type !== 'chunk') continue;
        const acc = {};
        for (const [id, mod] of Object.entries(chunk.modules)) {
          const len = mod.renderedLength || 0;
          if (!len) continue;
          const key = classify(id);
          acc[key] = (acc[key] || 0) + len;
        }
        out[file] = acc;
      }
      this.emitFile({ type: 'asset', fileName: '.vite/module-buckets.json', source: JSON.stringify(out) });
    },
  };
}`;

  // vite.config.ts — factory form to read env vars at config time.
  // Supports VITE_API_PROXY_TARGET (dev proxy) and VITE_BASE_PATH (production sub-path).
  const proxyBlock = `      server: env.VITE_API_PROXY_TARGET ? {
        proxy: {
          '/v1':     { target: env.VITE_API_PROXY_TARGET, changeOrigin: true },
          '/api':    { target: env.VITE_API_PROXY_TARGET, changeOrigin: true },
          '/login':  { target: env.VITE_API_PROXY_TARGET, changeOrigin: true },
          '/logout': { target: env.VITE_API_PROXY_TARGET, changeOrigin: true },
        },
      } : undefined,`;

  const viteConfig = viteAliases
    ? `import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

${bucketsPlugin}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    base: env.VITE_BASE_PATH ?? '/',
    plugins: [react(), bundleBuckets()],
    resolve: {
      alias: {
${viteAliases}
      },
    },
${proxyBlock}
${buildBlock}
  };
});
`
    : `import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

${bucketsPlugin}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    base: env.VITE_BASE_PATH ?? '/',
    plugins: [react(), bundleBuckets()],
${proxyBlock}
${buildBlock}
  };
});
`;

  // In workspace mode the CLI is available via the vendored canvas/ copy.
  // In npm mode (no viteAliases) there is no canvas/ directory — omit the script.
  const canvasScript = viteAliases ? { canvas: 'tsx canvas/packages/cli/src/index.ts' } : {};

  return {
    // Consumer docs (architecture, building-a-plugin, customising-the-shell)
    ...docFiles,

    // Public assets (logo SVGs, avatar fallback)
    ...publicAssets,

    'package.json': JSON.stringify({
      name: appName,
      version: '0.0.1',
      private: true,
      type: 'module',
      scripts: {
        dev: 'vite',
        build: 'tsc -b && vite build',
        postbuild: 'node scripts/bundle-stats.mjs',
        preview: 'vite preview',
        typecheck: 'tsc --noEmit',
        ...canvasScript,
      },
      dependencies: {
        '@riai/canvas-contracts': canvasRef,
        '@riai/canvas-shell': canvasRef,
        '@riai/canvas-ui': canvasRef,
        'react': '^18.3.1',
        'react-dom': '^18.3.1',
        'react-router-dom': '^6.28.0',
      },
      devDependencies: {
        '@types/react': '^18.3.12',
        '@types/react-dom': '^18.3.1',
        '@vitejs/plugin-react': '^4.3.1',
        'typescript': '^5.5.3',
        'vite': '^6.0.0',
        'tsx': '^4.19.0',
      },
      // pnpm v10 blocks dependency build scripts by default. Vite needs esbuild's,
      // so allow it here — otherwise `pnpm dev` can fail on a fresh install.
      pnpm: {
        onlyBuiltDependencies: ['esbuild'],
      },
    }, null, 2),

    // pnpm config (mirrors the framework's .npmrc).
    '.npmrc': 'shamefully-hoist=false\nstrict-peer-dependencies=false\n',

    '.gitignore': `# dependencies
node_modules/

# build output
dist/
dist-ssr/

# environment files — never commit real secrets
.env.local
.env.*.local

# TypeScript / Vite
*.tsbuildinfo
.vite/

# test coverage
coverage/

# bundle stats
public/bundle-stats.json

# editor
.DS_Store
.idea/
*.suo
*.ntvs*
*.njsproj
*.sln
*.sw?
`,

    '.env.example': `# Canvas shell configuration
# Copy to .env.local and fill in values for local development.

# Auth adapter: 'offline' (dev stub — auto-logs in, no Keycloak needed) | 'bff-cookie' (production)
VITE_CANVAS_AUTH=offline

# Offline dev user — only applies when VITE_CANVAS_AUTH=offline.
# Override to give the dev user the same Keycloak groups your routes require.
# VITE_CANVAS_OFFLINE_GROUPS=riai-developers,your-product-group
# VITE_CANVAS_OFFLINE_NAME=Dev User
# VITE_CANVAS_OFFLINE_EMAIL=dev@riai.local

# BFF base URL — used by bff-cookie adapter for /v1/auth/me, /login, /logout, and sidebar API calls.
# Leave empty when using the dev proxy (VITE_API_PROXY_TARGET) with offline auth.
# VITE_CANVAS_API_URL=https://your-bff.example.com

# Dev proxy target — Vite forwards /v1, /api, /login, /logout to this URL during development.
# Removes the need for CORS config on your local backend.
# VITE_API_PROXY_TARGET=http://localhost:8000

# Production base path — set this if the app is served from a sub-path (e.g. /canvas).
# Default is '/' (root).
# VITE_BASE_PATH=/

# Toggle the Canvas DevPanel (floating ⚡ overlay showing plugins, bundles, dependency rules).
# Enabled by default in dev. Set to 'false' to hide it.
# VITE_CANVAS_DEVPANEL=false

# Comma-separated plugin IDs to skip at startup (useful for disabling a plugin per environment).
# VITE_CANVAS_DISABLED_PLUGINS=some-plugin-id,another-id

# Feature flags as a JSON object — read via useFeatureFlag('flag-name') in your components.
# VITE_CANVAS_FLAGS={"my-feature":true,"another-feature":false}
`,

    'vite.config.ts': viteConfig,

    'tsconfig.json': JSON.stringify({
      compilerOptions: {
        target: 'ES2020',
        useDefineForClassFields: true,
        lib: ['ES2020', 'DOM', 'DOM.Iterable'],
        module: 'ESNext',
        skipLibCheck: true,
        moduleResolution: 'bundler',
        allowImportingTsExtensions: true,
        isolatedModules: true,
        moduleDetection: 'force',
        noEmit: true,
        jsx: 'react-jsx',
        strict: true,
      },
      include: ['src'],
    }, null, 2),

    'index.html': `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${appTitle}</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`,

    'src/main.tsx': `import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
`,

    // App.tsx — aligned with construct-ui:
    //   - Auth wired with autoLogin: false + loginPath '/' (landing plugin handles the splash)
    //   - AppLayout passed to AppRoutes so sidebar/header chrome is in place
    //   - CanvasAuthBridge listens for auth events from embedded micro-frontends
    //   - routerBasename from VITE_BASE_PATH for sub-path deployments
    'src/App.tsx': `import { BrowserRouter } from 'react-router-dom';
import { AppRoutes, CanvasProvider, DevPanel, pluginRegistry } from '@riai/canvas-shell';
import { ThemeProvider } from '@riai/canvas-ui';
import { registerPlugins } from './plugins';
import { AppLayout } from './components/AppLayout';
import { CanvasAuthBridge } from './components/CanvasAuthBridge';

registerPlugins(pluginRegistry);

// DevPanel — floating ⚡ overlay: plugin registry, dependency layers, bundle rules,
// and (after a production build) chunk sizes. Dev-only — Vite strips it from prod.
// ON by default in dev. To turn it OFF, set VITE_CANVAS_DEVPANEL=false in .env.local.
const showDevPanel = import.meta.env.DEV && import.meta.env.VITE_CANVAS_DEVPANEL !== 'false';

// Stable config objects — avoid inline literals in JSX props which create new
// references every render and break CanvasProvider's memoization.
const AUTH_CONFIG = {
  autoLogin: false,
  loginPath: '/',
} as const;

// Vite sets BASE_URL from the \`base\` config option (driven by VITE_BASE_PATH env var).
// Strip the trailing slash React Router doesn't want; leave undefined when at root.
const baseUrl = import.meta.env.BASE_URL ?? '/';
const routerBasename = baseUrl === '/' ? undefined : baseUrl.replace(/\\/$/, '');

export function App() {
  return (
    <ThemeProvider initialTenant="default" initialMode="light">
      {/* auth: autoLogin=false so the landing page shows before SSO kicks in.
          Guarded routes redirect to loginPath ('/') with ?returnTo= so the user
          lands back where they were after logging in.
          branding: update appName, logo, and support href for your product. */}
      <CanvasProvider
        branding={{ appName: '${appTitle}', support: { href: '/support' } }}
        auth={AUTH_CONFIG}
      >
        {/* Listens for 'canvas-auth-required' events from embedded micro-frontends
            and delegates re-auth to the canvas shell login flow. */}
        <CanvasAuthBridge />
        <BrowserRouter basename={routerBasename}>
          {/* AppLayout supplies the sidebar + header chrome for every route.
              To replace the chrome entirely, write a component that renders
              <Outlet /> and pass it here instead: <AppRoutes layout={MyLayout} /> */}
          <AppRoutes layout={AppLayout} />
          {showDevPanel && <DevPanel />}
        </BrowserRouter>
      </CanvasProvider>
    </ThemeProvider>
  );
}
`,

    'src/vite-env.d.ts': `/// <reference types="vite/client" />\n`,

    // ── Shell chrome ──────────────────────────────────────────────────────────

    // Smart layout: picks "page" or "tabular" chrome based on the current route.
    // By default every route gets "page" mode (sidebar + header, no tab bar).
    // To add the tabular workspace for specific routes (e.g. /canvas, /workspace),
    // add a path check in isTabularContext and pass tabBar={AppTabBar} to <Layout />.
    'src/components/AppLayout.tsx': `import { useLocation } from 'react-router-dom';
import { Layout } from '@riai/canvas-shell';
import { AppHeader } from './AppHeader';
import { AppSidebar } from './AppSidebar';
import { AppTabBar } from './AppTabBar';

/**
 * Root shell layout. Decides the chrome template per route.
 *
 *   'page'    — sidebar + header, no tab bar. Default for most routes.
 *   'tabular' — adds a tab bar for workspace-style surfaces (e.g. /canvas, /workspace).
 *               Uncomment the check below and add your paths to isTabularContext.
 */
// function isTabularContext(pathname: string): boolean {
//   return pathname === '/canvas' || pathname.startsWith('/canvas/');
// }

export function AppLayout() {
  const { pathname } = useLocation();
  // const isTabular = isTabularContext(pathname);
  void pathname; // used when tabular mode is enabled above

  return (
    <Layout
      header={AppHeader}
      sidebar={AppSidebar}
      // tabBar={isTabular ? AppTabBar : undefined}
      // contentChrome={isTabular ? 'tabular' : 'page'}
      contentChrome="page"
    />
  );
}
`,

    'src/components/AppHeader.tsx': `import { Header } from '@riai/canvas-shell';

/**
 * Application header. Thin wrapper around the framework Header so you can
 * customise it later (extra actions, product-specific branding, user avatar)
 * without changing AppLayout.
 */
export function AppHeader() {
  return <Header />;
}
`,

    // Generic sidebar: nav items, user info from useAuth, sign-out.
    // Add SidebarDataAdapter to CanvasProvider's sidebar prop in App.tsx to enable
    // data sections (ProjectsSection, RecentChatsSection, ArchivedSection).
    'src/components/AppSidebar.tsx': `import { useNavigate } from 'react-router-dom';
import { Sidebar } from '@riai/canvas-ui';
import { SidebarNavItem } from '@riai/canvas-shell';
import { useAuth } from '@riai/canvas-contracts';

/**
 * Application sidebar. Update the nav items below to match your app's routes.
 *
 * To add data sections (recent chats, projects, archive) implement a
 * SidebarDataAdapter and pass it via CanvasProvider's sidebar.adapter prop
 * in App.tsx. See @riai/canvas-contracts SidebarDataAdapter for the interface.
 */
export function AppSidebar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <Sidebar
      nav={
        <>
          {/* Add your app's navigation links here */}
          <SidebarNavItem to="/home" label="Home" icon="home" />
        </>
      }
      user={{ name: user?.name, email: user?.email }}
      onSignOut={() => void logout()}
      onProfileClick={() => navigate('/profile')}
      storageKey="${appName}-sidebar-collapsed"
    />
  );
}
`,

    // Tab bar for 'tabular' layout contexts. Wire into AppLayout when needed.
    'src/components/AppTabBar.tsx': `import { useNavigate } from 'react-router-dom';
import { TabBarSection } from '@riai/canvas-shell';

/**
 * Tab bar for "tabular" layout contexts (multi-pane workspaces).
 * Enable in AppLayout.tsx by uncommenting the tabBar + contentChrome props.
 */
export function AppTabBar() {
  const navigate = useNavigate();
  return (
    <TabBarSection
      storageKey="${appName}-tabs"
      homePath="/home"
      onNewTab={() => navigate('/home')}
    />
  );
}
`,

    // Generic auth bridge — no changes needed unless you embed micro-frontends
    // that dispatch 'canvas-auth-required' window events.
    'src/components/CanvasAuthBridge.tsx': `import { useEffect } from 'react';
import { useAuth } from '@riai/canvas-contracts';

/**
 * Listens for 'canvas-auth-required' from embedded micro-frontends (e.g. a
 * Module Federation remote) and delegates re-authentication to the Canvas
 * shell login flow.
 */
export function CanvasAuthBridge() {
  const { login, state } = useAuth();

  useEffect(() => {
    const onAuthRequired = () => {
      if (state === 'loading') return;
      const returnTo = \`\${window.location.pathname}\${window.location.search}\${window.location.hash}\`;
      login?.(returnTo);
    };

    window.addEventListener('canvas-auth-required', onAuthRequired);
    return () => window.removeEventListener('canvas-auth-required', onAuthRequired);
  }, [login, state]);

  return null;
}
`,

    // Landing page registered at '/' with bypassLayout: true — full-screen splash
    // without shell chrome. Update the copy below for your product.
    'src/components/AppLandingPage.tsx': `import { CanvasLandingPage } from '@riai/canvas-shell';

/**
 * Application login / landing page. Update the copy below for your product.
 * Auth state and redirect logic are handled by CanvasLandingPage via shell
 * contexts — no props other than branding copy are needed here.
 *
 * redirectTo is intentionally omitted: CanvasLandingPage auto-detects the first
 * registered plugin route (respecting basePath prefixes) so the redirect is always
 * correct regardless of how the plugin declares its routes.
 */
export function AppLandingPage() {
  return (
    <CanvasLandingPage
      heroTitle="${appTitle}"
      heroSubtitle="Your tagline here"
      cardTitle="Get Started"
      loginButtonText="Login with SSO"
      supportHref="mailto:support@example.com"
      copyrightText="© 2026 Your Organisation. All rights reserved."
    />
  );
}
`,

    // ── Plugins ────────────────────────────────────────────────────────────────

    'src/plugins/landingPlugin.ts': `import { lazy } from 'react';
import type { PluginModule } from '@riai/canvas-contracts';

// Lazily imported so the landing bundle is only fetched when '/' is visited
// and the user is unauthenticated (CanvasLandingPage redirects away if already logged in).
const AppLandingPage = lazy(() =>
  import('../components/AppLandingPage').then((m) => ({ default: m.AppLandingPage })),
);

/**
 * Landing / splash page plugin.
 *
 * Claims the root path '/' with bypassLayout: true so the full-screen splash
 * renders without shell chrome (sidebar / header). Authenticated users are
 * redirected to redirectTo before the page paints.
 */
const landingPlugin: PluginModule = {
  id: '${appName}-landing',
  routeManifest: {
    guestId: '${appName}-landing',
    basePath: '/',
    routes: [
      {
        path: '/',
        component: AppLandingPage,
        bypassLayout: true,
      },
    ],
  },
};

export default landingPlugin;
`,

    'src/plugins/index.ts': `import type { pluginRegistry } from '@riai/canvas-shell';
import type { PluginConfig, PluginModule } from '@riai/canvas-contracts';
import landingPlugin from './landingPlugin';

type PluginRegistry = typeof pluginRegistry;

// Auto-discovers every plugin under packages/.
// A plugin package needs: src/index.tsx (default export: PluginModule) and an
// optional plugin.config.json (id, name, version, description, author).
const modules = import.meta.glob('../../packages/*/src/index.tsx', { eager: true }) as Record<
  string,
  { default: PluginModule }
>;
const configs = import.meta.glob('../../packages/*/plugin.config.json', { eager: true }) as Record<
  string,
  {
    default: {
      id?: string;
      name?: string;
      version?: string;
      description?: string;
      author?: string;
      /** 'dev' = only register in development (import.meta.env.DEV). Omit for all envs. */
      env?: 'dev';
      appearInSidebar?: boolean;
      sidebarLabel?: string;
      sidebarIcon?: string;
      sidebarHref?: string;
    };
  }
>;

export function registerPlugins(registry: PluginRegistry): void {
  const disabledRaw = (import.meta.env.VITE_CANVAS_DISABLED_PLUGINS as string | undefined) ?? '';
  const disabled = new Set(
    disabledRaw.split(',').map((s) => s.trim()).filter(Boolean),
  );

  // ── First-party plugins (not auto-discoverable via glob) ──────────────────
  // Landing page — registered before auto-discovered plugins so its '/' route
  // wins over any catch-all.
  if (!disabled.has(landingPlugin.id)) {
    registry.registerStatic(
      {
        id: landingPlugin.id,
        name: '${appTitle} Landing',
        version: '1.0.0',
        metadata: { author: '', description: 'Login splash page' },
      },
      landingPlugin,
    );
  }

  // ── Auto-discovered plugins (packages/*/src/index.tsx) ────────────────────
  for (const [path, mod] of Object.entries(modules)) {
    const plugin = mod.default;
    if (!plugin?.id) continue;

    const dir = path.replace(/\\/src\\/index\\.tsx$/, '');
    const cfg = configs[\`\${dir}/plugin.config.json\`]?.default ?? {};

    const config: PluginConfig = {
      id: cfg.id ?? plugin.id,
      name: cfg.name ?? plugin.id,
      version: cfg.version ?? '0.0.1',
      metadata: { author: cfg.author ?? '', description: cfg.description ?? '' },
      ...(cfg.appearInSidebar !== undefined && { appearInSidebar: cfg.appearInSidebar }),
      ...(cfg.sidebarLabel && { sidebarLabel: cfg.sidebarLabel }),
      ...(cfg.sidebarIcon && { sidebarIcon: cfg.sidebarIcon }),
      ...(cfg.sidebarHref && { sidebarHref: cfg.sidebarHref }),
    };

    if (disabled.has(config.id)) continue;
    if (cfg.env === 'dev' && !import.meta.env.DEV) continue;

    registry.registerStatic(config, plugin);
  }
}
`,

    'scripts/bundle-stats.mjs': `/**
 * bundle-stats.mjs — writes public/bundle-stats.json (+ dist/) that the Canvas
 * DevPanel's Bundle tab reads. Runs automatically after \`pnpm build\` via the
 * "postbuild" script. Pure Node, no dependencies.
 */
import { readdirSync, statSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { join, resolve } from 'path';
import { gzipSync } from 'zlib';
import { fileURLToPath } from 'url';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const distDir = join(root, 'dist');
const assetsDir = join(distDir, 'assets');

if (!existsSync(assetsDir)) {
  console.error('[bundle-stats] dist/assets not found — run the build first');
  process.exit(0); // never fail the build
}

// Map output filename -> "plugin-<id>" using the Vite manifest, so each plugin's
// lazy chunk is labelled by which plugin it belongs to (matches the DevPanel).
const fileToPlugin = new Map();
const manifestPath = join(distDir, '.vite', 'manifest.json');
if (existsSync(manifestPath)) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  for (const [src, entry] of Object.entries(manifest)) {
    const marker = 'packages/';
    const at = src.indexOf(marker);
    if (at === -1 || !entry.file) continue;
    const dir = src.slice(at + marker.length).split('/')[0];
    if (dir.endsWith('-plugin')) {
      fileToPlugin.set(entry.file.replace('assets/', ''), 'plugin-' + dir.slice(0, -'-plugin'.length));
    }
  }
}

function baseName(file) {
  const noExt = file.endsWith('.css') ? file.slice(0, -4) : file.slice(0, -3);
  // strip a trailing Vite content hash: -<8 chars from the base64url alphabet>
  // (the hash itself may contain '-' or '_', e.g. "Ddm-kKJ5")
  return noExt.replace(/-[A-Za-z0-9_-]{8}$/, '');
}

function classify(file) {
  if (fileToPlugin.has(file)) return fileToPlugin.get(file);
  if (file.endsWith('.css')) return 'styles';
  const base = baseName(file);
  if (base.endsWith('Adapter')) return 'auth-adapters';
  if (base === 'index') return 'app';
  return base; // a code-split chunk keeps its own readable name
}

const chunks = new Map();
for (const file of readdirSync(assetsDir)) {
  if (!file.endsWith('.js') && !file.endsWith('.css')) continue;
  const full = join(assetsDir, file);
  const raw = statSync(full).size;
  const gz = gzipSync(readFileSync(full)).length;
  const name = classify(file);
  if (!chunks.has(name)) chunks.set(name, { name, files: [], sizeBytes: 0, gzipBytes: 0 });
  const c = chunks.get(name);
  c.files.push(file);
  c.sizeBytes += raw;
  c.gzipBytes += gz;
}

// Break each chunk down by source (canvas vs react vs your code) using the
// per-module byte buckets emitted by the bundleBuckets() build plugin. Final
// gz/raw is split proportionally to each bucket's rendered bytes.
const bucketsPath = join(distDir, '.vite', 'module-buckets.json');
const fileBuckets = existsSync(bucketsPath) ? JSON.parse(readFileSync(bucketsPath, 'utf8')) : {};
for (const c of chunks.values()) {
  const agg = {};
  for (const f of c.files) {
    const b = fileBuckets['assets/' + f] || fileBuckets[f] || {};
    for (const [k, v] of Object.entries(b)) agg[k] = (agg[k] || 0) + v;
  }
  const total = Object.values(agg).reduce((a, b) => a + b, 0);
  const keys = Object.keys(agg);
  if (total > 0 && keys.length > 1) {
    c.subChunks = keys
      .map((k) => ({
        name: k,
        sizeBytes: Math.round((c.sizeBytes * agg[k]) / total),
        gzipBytes: Math.round((c.gzipBytes * agg[k]) / total),
      }))
      .sort((a, b) => b.gzipBytes - a.gzipBytes);
  }
}

const stats = {
  generatedAt: new Date().toISOString(),
  chunks: [...chunks.values()].sort((a, b) => b.gzipBytes - a.gzipBytes),
};

const out = JSON.stringify(stats, null, 2);
mkdirSync(join(root, 'public'), { recursive: true });
writeFileSync(join(root, 'public', 'bundle-stats.json'), out);
if (existsSync(join(root, 'dist'))) writeFileSync(join(root, 'dist', 'bundle-stats.json'), out);
console.log('[bundle-stats] wrote bundle-stats.json (' + stats.chunks.length + ' chunks)');
`,

    'README.md': `# ${appTitle}

A Canvas shell application. **Full docs in [\`docs/\`](./docs/README.md)** —
architecture, building a plugin, and customising the shell.

## Getting started

\`\`\`bash
cp .env.example .env.local   # configure auth and API proxy
pnpm install
pnpm dev
\`\`\`

## Adding plugins

\`\`\`bash
pnpm canvas new plugin my-feature --outdir packages
pnpm install
\`\`\`

Plugins under \`packages/\` are auto-discovered — no edits to \`src/\`. See
[\`docs/building-a-plugin.md\`](./docs/building-a-plugin.md).

## Shell chrome

This app uses the Canvas shell chrome — sidebar, header, and page layouts — out of the box.
Edit the components in \`src/components/\` to customise each piece:

| File | What it controls |
|---|---|
| \`AppLayout.tsx\` | Switches between page and tabular layout per route |
| \`AppHeader.tsx\` | Header content (add extra actions, custom branding) |
| \`AppSidebar.tsx\` | Sidebar nav items and data sections |
| \`AppTabBar.tsx\` | Tab bar for tabular contexts (enable in AppLayout) |
| \`AppLandingPage.tsx\` | Login splash copy and branding |

- **Auth:** \`src/App.tsx\` — update \`CanvasProvider\` branding / auth config.
- **Base path:** set \`VITE_BASE_PATH\` in \`.env.local\` for sub-path deployments.
- **API proxy:** set \`VITE_API_PROXY_TARGET\` in \`.env.local\` to proxy \`/v1\` / \`/api\` in dev.
`,

    'AGENTS.md': `# AGENTS.md — ${appTitle} (built on Canvas)

This is a Canvas shell app. The framework lives in \`@riai/canvas-*\` packages
(installed via npm — see \`.npmrc\` for the registry). Features go into plugins under \`packages/\`.

## Rules

- **New features → new plugin** under \`packages/\` (auto-discovered, no wiring needed).
  Use \`canvas new plugin <name> --outdir packages\` to scaffold one.
- **Chrome lives in \`src/components/\`** — edit \`AppSidebar\`, \`AppHeader\`, \`AppLayout\`
  etc. to customise the shell. Don't build a parallel chrome.
- **Plugins import only \`@riai/canvas-ui\` + \`@riai/canvas-contracts\`** — never
  \`@riai/canvas-shell\` internals or another plugin's package.
- **UI rules:** use design tokens (\`var(--color-*)\`), reuse \`@riai/canvas-ui\` components.
  No Tailwind, MUI, or hardcoded colours. Keep components ≲ 200 lines.
- **Auth is opaque:** never read/write tokens from localStorage or sessionStorage.
  Use \`useAuth()\` from \`@riai/canvas-contracts\` for user identity.
`,

    '.github/copilot-instructions.md': `# GitHub Copilot — ${appTitle}

Read \`AGENTS.md\` before writing code.

- New features → Canvas **plugin** under \`packages/\`. Auto-discovered, no wiring needed.
- Edit \`src/components/\` to customise shell chrome. Don't hand-roll sidebar/header.
- Plugins import only \`@riai/canvas-ui\` + \`@riai/canvas-contracts\`. Never \`@riai/canvas-shell\`.
- Design tokens only — \`var(--color-*)\`. No Tailwind, MUI, or hardcoded colours.
- Components ≲ 200 lines — split into components + hooks.
- No localStorage/sessionStorage token handling. Use \`useAuth()\` from \`@riai/canvas-contracts\`.
`,
  };
}

// ─── scaffoldApp ──────────────────────────────────────────────────────────────

export function scaffoldApp(
  appName: string,
  outDir: string,
  canvasRef: string,
  viteAliases?: string,
): void {
  const targetDir = resolve(outDir, appName);
  if (existsSync(targetDir)) {
    console.error(`\n  Error: directory already exists: ${targetDir}\n`);
    process.exit(1);
  }
  const files = buildAppFiles(appName, canvasRef, viteAliases);
  for (const [relPath, content] of Object.entries(files)) {
    const fullPath = join(targetDir, relPath);
    mkdirSync(join(fullPath, '..'), { recursive: true });
    writeFileSync(fullPath, content, 'utf8');
    console.log(`    + ${relPath}`);
  }
}

// ─── CLI entrypoint ───────────────────────────────────────────────────────────

const scriptPath = process.argv[1] ?? '';
const isMain = scriptPath.endsWith('create-app/src/index.ts')
  || scriptPath === fileURLToPath(import.meta.url);

if (isMain) {
  const args = process.argv.slice(2);
  function getFlag(flag: string): string | undefined {
    const i = args.indexOf(flag);
    return i !== -1 ? args[i + 1] : undefined;
  }

  const appName = args.find((a: string) => !a.startsWith('--'));
  const outDir  = resolve(process.cwd(), getFlag('--outdir') ?? '.');

  if (!appName) {
    console.error('\n  Usage: create-canvas-app <app-name> [--outdir <path>]\n');
    process.exit(1);
  }

  const canvasRef = existsSync(resolve(process.cwd(), 'pnpm-workspace.yaml'))
    ? 'workspace:*'
    : '^0.0.1';

  console.log(`\n  Scaffolding Canvas app: ${appName}\n`);
  scaffoldApp(appName, outDir, canvasRef);
  console.log(`\n  Done!\n    cd ${appName}\n    pnpm install\n    pnpm dev\n`);
}
