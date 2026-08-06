import { createLogger, defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import federation from '@originjs/vite-plugin-federation';
import tailwindcss from '@tailwindcss/vite';
import { resolve, dirname, join, isAbsolute } from 'path';
import { fileURLToPath } from 'url';
import type { IncomingMessage, ServerResponse } from 'node:http';

// construct-ui consumes @riai/canvas-* as published packages from CodeArtifact (see .npmrc).
// The legacy `web` app is still resolved from ../web SOURCE during the strangler migration.
const __dirname = fileURLToPath(new URL('.', import.meta.url));

// Repo root (312826_Canvas) — the live legacy app (../web) is resolved from source here.
const repoRoot = resolve(__dirname, '..');

// ─────────────────────────────────────────────────────────────────────────────
// legacy-auth-shim — the first real framework adoption + web shrink.
//
// Redirects the legacy `web` app's three auth entry points to construct-ui shims backed by
// the Canvas shell's auth (@riai/canvas-contracts useAuth → BffCookieAdapter / Offline dev
// adapter resolved by CanvasProvider). So the legacy app, when hosted in construct-ui, uses
// the FRAMEWORK's auth instead of web's bespoke Keycloak/BFF auth.
//
// It computes the target from source+importer itself (no this.resolve), so it keeps
// working after the now-dead web auth files are deleted. web/src is otherwise untouched.
// ─────────────────────────────────────────────────────────────────────────────
function legacyAuthShim() {
  const webSrc = resolve(repoRoot, 'web/src').replace(/\\/g, '/');
  const shimDir = resolve(__dirname, 'packages/legacy/src/shims/auth');
  const targets: Array<[string, string]> = [
    [`${webSrc}/auth/hooks/useAuth`, resolve(shimDir, 'useAuth.ts')],
    [`${webSrc}/auth/context/AuthProvider`, resolve(shimDir, 'AuthProvider.tsx')],
    [`${webSrc}/auth/components/ProtectedRoute`, resolve(shimDir, 'ProtectedRoute.tsx')],
  ];
  return {
    name: 'legacy-auth-shim',
    enforce: 'pre' as const,
    resolveId(source: string, importer: string | undefined) {
      if (!importer || !/useAuth|AuthProvider|ProtectedRoute/.test(source)) return null;
      let abs: string;
      if (source.startsWith('@/')) abs = join(webSrc, source.slice(2));
      else if (source.startsWith('.')) abs = resolve(dirname(importer), source);
      else if (isAbsolute(source)) abs = source; // alias may have pre-resolved it
      else return null;
      const norm = abs.replace(/\\/g, '/').replace(/\.(t|j)sx?$/, '');
      for (const [needle, shim] of targets) {
        if (norm === needle) return shim;
      }
      return null;
    },
  };
}

/**
 * Redirects Favorites navigation to the construct-ui shim so each favorite opens
 * `/playground/:chatId` (new shell tab) instead of always `/playground`.
 *
 * Only shim hooks that already exist in web. Inline navigates / JourneyPage
 * REPLACE-to-bare-`/playground` are handled by PlaygroundTabNavigateProvider
 * (mounted in App.tsx).
 */
function legacyNavigationShim() {
  const webSrc = resolve(repoRoot, 'web/src').replace(/\\/g, '/');
  const shim = resolve(__dirname, 'packages/legacy/src/shims/navigation/useOpenFavoriteNavigation.ts');
  const needle = `${webSrc}/hooks/useOpenFavoriteNavigation`;
  return {
    name: 'legacy-navigation-shim',
    enforce: 'pre' as const,
    resolveId(source: string, importer: string | undefined) {
      if (!importer || !/useOpenFavoriteNavigation/.test(source)) return null;
      let abs: string;
      if (source.startsWith('@/')) abs = join(webSrc, source.slice(2));
      else if (source.startsWith('.')) abs = resolve(dirname(importer), source);
      else if (isAbsolute(source)) abs = source;
      else return null;
      const norm = abs.replace(/\\/g, '/').replace(/\.(t|j)sx?$/, '');
      if (norm === needle) return shim;
      return null;
    },
  };
}

/**
 * `@riai/canvas-ui` publishes `img()`/`getAssetUrl()` with BASE_URL baked to `"/"`.
 * Under `/riai/canvas-web/` that breaks header logos and theme icons. Redirect the
 * package's assets entry to a host shim that reads construct-ui's Vite BASE_URL.
 */
function canvasUiAssetsShim() {
  const shim = resolve(__dirname, 'src/assets/publicAssets.ts');
  return {
    name: 'canvas-ui-assets-shim',
    enforce: 'pre' as const,
    resolveId(source: string, importer: string | undefined) {
      const normSource = source.replace(/\\/g, '/');
      if (
        normSource.includes('@riai/canvas-ui') &&
        /\/assets\/index(\.js)?$/.test(normSource)
      ) {
        return shim;
      }
      if (!importer) return null;
      const normImporter = importer.replace(/\\/g, '/');
      if (!normImporter.includes('/node_modules/@riai/canvas-ui/')) return null;
      // Relative imports from LogoImage / ThemeToggleButton / etc.
      if (
        normSource === '../../assets/index.js' ||
        normSource === '../../assets/index' ||
        /\/assets\/index(\.js)?$/.test(normSource)
      ) {
        return shim;
      }
      return null;
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Module Federation (MF v1) — temporary bridge for Enterprise Memory
//
// Enterprise Memory is deployed independently at /riai/canvas-em-web/ and
// builds with @originjs/vite-plugin-federation (MF v1). This config makes
// construct-ui a MF v1 host so import('canvasEmWeb/EnterpriseMemoryAdminApp')
// in web/src/micro-frontends/registry.ts resolves to the real remote at runtime.
//
// Same-origin path: works on every environment without a per-environment rebuild.
//
// TEMPORARY — remove when the full federation migration is complete:
// See docs/specs/EnterpriseMemory-Federation-Migration-Spec.md
// ─────────────────────────────────────────────────────────────────────────────
const federationPlugin = federation({
  name: 'construct-ui',
  filename: 'remoteEntry.js',
  remotes: {
    canvasEmWeb: {
      external:
        process.env.VITE_MF_CANVASEMWEB_REMOTE_URL ||
        '/riai/canvas-em-web/assets/remoteEntry.js',
      externalType: 'url',
      format: 'esm',
      from: 'vite',
    },
  },
  shared: {
    react: { singleton: true, requiredVersion: '^18.3.0', eager: true },
    'react-dom': { singleton: true, requiredVersion: '^18.3.0', eager: true },
  },
});

function bundleBuckets() {
  function classify(id) {
    if (id.includes('node_modules/@riai/canvas-')) return 'canvas (framework)';
    if (id.includes('/web/src/') || id.includes('/web/library/')) return 'legacy (web)';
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
}

// Suppress Vite's built-in "http proxy error" log lines — these fire when the
// backend or a remote dev server isn't running locally, and are noisy for anyone
// not actively using that service.
const logger = createLogger();
const _origError = logger.error.bind(logger);
logger.error = (msg, opts) => {
  if (msg.includes('http proxy error')) return;
  _origError(msg, opts);
};

// ─────────────────────────────────────────────────────────────────────────────
// CP remote transparent proxy
//
// A plain Vite proxy for /__cp_remote/ → :5175 breaks because the CP Vite dev
// server's remoteEntry.js uses absolute paths like /node_modules/.vite/deps/…
// which the browser resolves against :3000, not :5175. This middleware sits in
// front of the proxy, fetches JS from :5175, rewrites those absolute Vite
// internal paths to /__cp_remote/… so they loop back through this same
// middleware, and serves the result. Non-JS assets pass through unchanged.
// ─────────────────────────────────────────────────────────────────────────────
const CP_ORIGIN = 'http://localhost:5175';
const CP_PREFIX = '/__cp_remote';
// Absolute paths emitted by the Vite dev server that must be rewritten.
const VITE_ABS_RE = /(["'`])(\/(?:node_modules|@vite|@fs|@id|__vite|src)[^"'`]*)/g;

const EM_ORIGIN = 'http://localhost:5174';
const EM_PREFIX = '/riai/canvas-em-web';

function cpRemotePlugin() {
  return {
    name: 'cp-remote-rewrite',
    configureServer(server: { middlewares: { use: (fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void } }) {
      server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
        if (!req.url?.startsWith(CP_PREFIX + '/') && req.url !== CP_PREFIX) return next();

        const targetPath = req.url.slice(CP_PREFIX.length) || '/';
        try {
          const upstream = await fetch(`${CP_ORIGIN}${targetPath}`);
          const ct = upstream.headers.get('content-type') ?? '';
          const isJs = ct.includes('javascript') || ct.includes('text/plain') ||
                       /\.(js|mjs|ts|tsx)(\?|$)/.test(targetPath);

          if (!isJs) {
            const buf = await upstream.arrayBuffer();
            if (ct) res.setHeader('Content-Type', ct);
            res.end(Buffer.from(buf));
            return;
          }

          let body = await upstream.text();
          // Rewrite /node_modules/…, /@vite/…, /@fs/… → /__cp_remote/…
          // so the browser fetches them from :3000 which proxies back to :5175.
          body = body.replace(VITE_ABS_RE, `$1${CP_PREFIX}$2`);
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.end(body);
        } catch {
          next();
        }
      });
    },
  };
}

function emRemotePlugin() {
  return {
    name: 'em-remote-rewrite',
    configureServer(server: { middlewares: { use: (fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void } }) {
      server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
        if (!req.url?.startsWith(EM_PREFIX + '/') && req.url !== EM_PREFIX) return next();

        const targetPath = req.url.slice(EM_PREFIX.length) || '/';
        try {
          const upstream = await fetch(`${EM_ORIGIN}${targetPath}`);
          const ct = upstream.headers.get('content-type') ?? '';
          const isJs = ct.includes('javascript') || ct.includes('text/plain') || /\.(js|mjs|ts|tsx)(\?|$)/.test(targetPath);

          if (!isJs) {
            const buf = await upstream.arrayBuffer();
            if (ct) res.setHeader('Content-Type', ct);
            res.end(Buffer.from(buf));
            return;
          }

          let body = await upstream.text();
          // Rewrite absolute Vite internal paths to route via the host proxy __em_remote
          body = body.replace(VITE_ABS_RE, `$1/__em_remote$2`);
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.end(body);
        } catch {
          next();
        }
      });
    },
  };
}

function silenced(opts: Record<string, unknown>): Record<string, unknown> {
  return {
    ...opts,
    configure(proxy: { on: (event: string, cb: (...args: unknown[]) => void) => void }) {
      proxy.on('error', (_err, _req, res) => {
        const r = res as { writeHead?: (code: number, h: Record<string, string>) => void; end?: (b: string) => void };
        r.writeHead?.(502, { 'Content-Type': 'application/json' });
        r.end?.('{"error":"backend_unavailable"}');
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  // .env / .env.local are not in process.env when this file runs — load explicitly.
  const env = loadEnv(mode, __dirname, '');
  const apiProxyTarget = env.VITE_API_PROXY_TARGET || 'http://localhost:8000';
  const localisationProxyTarget =
    env.VITE_LOCALISATION_PROXY_TARGET ||
    'https://dev01.riai-le.accenture.com';

  return {
    customLogger: logger,
    base: env.VITE_BASE_PATH || '/',
    plugins: [
      tailwindcss(),
      emRemotePlugin(),
      federationPlugin,
      legacyAuthShim(),
      legacyNavigationShim(),
      canvasUiAssetsShim(),
      cpRemotePlugin(),
      react(),
      bundleBuckets(),
    ],
    resolve: {
      alias: {
        // @riai/canvas-* are installed from CodeArtifact (node_modules) — no source aliases.
        // Legacy product (the live `web` app) — referenced from ../web SOURCE so `web`
        // stays the single source of truth (teams keep working there; construct-ui reflects it).
        // INTERIM: pages get migrated into real @riai/canvas-* plugins; web is deleted only at the
        // end. See packages/legacy/README.md.
        // `@reinvention-ai/canvas-core` must come BEFORE `@` so it isn't shadowed.
        '@reinvention-ai/canvas-core/styles': resolve(repoRoot, 'web/library/styles/index.css'),
        '@reinvention-ai/canvas-core': resolve(repoRoot, 'web/library/index.ts'),
        '@': resolve(repoRoot, 'web/src'),
      },
      // Framework + legacy source live in sibling folders that each have their own
      // node_modules. Without dedupe, their `import 'react'`/'react-router-dom' would
      // resolve duplicate copies (→ invalid hook calls / two Router contexts). Force a
      // single instance from construct-ui's node_modules.
      // NOTE: @riai/canvas-ui deps must also be deduped — Docker only installs construct-ui's
      // deps, so Rollup must resolve canvas-ui's imports from here (node_modules), not the Framework repo.
      dedupe: [
        'react',
        'react-dom',
        'react-router-dom',
        // i18next + react-i18next: @riai/canvas-shell uses useTranslation() internally
        // (LanguageConfigProvider). Without deduplication, Vite creates two module instances —
        // one for the shell bundle, one for the app — with different I18nContext objects.
        // That breaks React context propagation across the boundary (same symptom as two Reacts).
        'i18next',
        'react-i18next',
        // One AuthContext — shell + app must share the same contracts module.
        '@riai/canvas-contracts',
        '@module-federation/runtime',
        'react-aria-components',
        '@untitledui/icons',
        'tailwind-merge',
      ],
    },
    optimizeDeps: {
      // canvas-core is source-aliased (don't pre-bundle); y-monaco is ESM-finicky.
      // NOTE: we deliberately do NOT set `entries` to scan the legacy app — that forces
      // Vite to pre-bundle the whole old app's heavy deps (monaco, pdfjs, mermaid, …) at
      // startup, which blocks the dev server for minutes. Legacy deps are discovered
      // lazily as pages load instead (a first-load re-optimize may prompt one reload).
      exclude: ['@reinvention-ai/canvas-core', 'y-monaco'],
      include: ['react', 'react/jsx-dev-runtime', 'react-dom', 'react-dom/client'],
    },
    server: {
      port: 3000,
      strictPort: true,
      open: true,
      fs: {
        // Allow serving the framework + legacy source from outside construct-ui/.
        allow: [repoRoot],
      },
      // Proxy the legacy app's BFF/API calls to the backend in dev (see VITE_API_PROXY_TARGET in .env.local).
      proxy: {
        '/v1':     silenced({ target: apiProxyTarget, changeOrigin: true }),
        '/api':    silenced({ target: apiProxyTarget, changeOrigin: true }),
        '/auth':   silenced({ target: apiProxyTarget, changeOrigin: true }),
        '/login':  silenced({ target: apiProxyTarget, changeOrigin: true }),
        '/logout': silenced({ target: apiProxyTarget, changeOrigin: true }),
        '/riai/cp-superadmin-backend/': silenced({
          target: localisationProxyTarget,
          changeOrigin: true,
          secure: true,
        }),
        // Proxy EM remote so the browser sees it as same-origin (no CORS).
        // VITE_EM_REMOTE_URL should point to http://localhost:3000/__em_remote/remoteEntry.js
        '/__em_remote/': silenced({ target: 'http://localhost:5174', changeOrigin: true, rewrite: (path: string) => path.replace(/^\/__em_remote/, '') }),
        // Also proxy the deployed same-origin path used in environments: /riai/canvas-em-web/
        // so requests like /riai/canvas-em-web/assets/remoteEntry.js are forwarded to local :5174 during dev.
        '/riai/canvas-em-web/': silenced({
          target: 'http://localhost:5174',
          changeOrigin: true,
          rewrite: (path: string) => {
            // Map the production same-origin remoteEntry asset path to the preview server's file.
            if (/^\/riai\/canvas-em-web\/assets\/remoteEntry\.js/.test(path)) {
              return path.replace(/^\/riai\/canvas-em-web\/assets\/remoteEntry\.js/, '/remoteEntry.js');
            }
            return path.replace(/^\/riai\/canvas-em-web/, '');
          },
        }),
        // Proxy Control Plane remote — same-origin so @module-federation/runtime can import it.
        // VITE_CP_REMOTE_URL should point to http://localhost:3000/__cp_remote/remoteEntry.js
        '/__cp_remote/': silenced({ target: 'http://localhost:5175', changeOrigin: true, rewrite: (path: string) => path.replace(/^\/__cp_remote/, '') }),
        // Proxy Marketplace remote — same-origin (mirrors __em_remote / __cp_remote).
        // Local Marketplace preview: http://localhost:5001 — entryPoint should use
        // http://localhost:3000/__mp_remote/remoteEntry.js in VITE_CANVAS_PLUGINS.
        '/__mp_remote/': silenced({ target: 'http://localhost:5001', changeOrigin: true, rewrite: (path: string) => path.replace(/^\/__mp_remote/, '') }),
        // Proxy Control Plane API — avoids collision with canvas's /v1 proxy (which goes to uat01).
        // CP app should set VITE_API_BASE_URL=/__cp_api when running inside canvas.
        '/__cp_api/': silenced({ target: 'http://localhost:8010', changeOrigin: true, rewrite: (path: string) => path.replace(/^\/__cp_api/, '') }),
      },
    },
    build: {
      target: 'esnext',
      manifest: true,
      modulePreload: false,
      commonjsOptions: {
        include: [/canvas-core/, /node_modules/],
      },
    },
  };
});
