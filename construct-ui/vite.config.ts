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
    if (id.includes('/riai-framework/packages/') || id.includes('node_modules/@riai/canvas-')) return 'canvas (framework)';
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
// CP remote dev middleware
//
// The CP Vite dev server's remoteEntry.js contains absolute paths like
// /node_modules/.vite/deps/… which the browser resolves against :3000, not
// :5175. This middleware fetches JS from :5175, rewrites those paths to go
// through /__cp_remote/… (looping back here), and serves the result.
// Dev-only — has no effect in production builds.
// ─────────────────────────────────────────────────────────────────────────────
const CP_ORIGIN = 'http://localhost:5175';
const CP_PREFIX = '/__cp_remote';
// Rewrite absolute paths in ES module import positions only — `from "..."`, `import "..."`,
// and `import("...")`. Skips already-prefixed paths and protocol-relative URLs.
// Deliberately does NOT match arbitrary string literals (route paths, API URLs, HMR identifiers).
const VITE_ABS_RE = /((?:from|import)\s+["'`]|import\s*\(\s*["'`])(\/(?!\/|__cp_remote)[^"'`\r\n]*)/g;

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

function silenced(opts: Record<string, unknown>, injectCookie?: string): Record<string, unknown> {
  return {
    ...opts,
    configure(proxy: { on: (event: string, cb: (...args: unknown[]) => void) => void }) {
      if (injectCookie) {
        proxy.on('proxyReq', (proxyReq) => {
          (proxyReq as { setHeader(n: string, v: string): void }).setHeader('Cookie', injectCookie);
        });
      }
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
  // VITE_API_PROXY_TARGET may include a path prefix (e.g. https://dev01.../riai/canvas-backend).
  // Split it so http-proxy gets just the host while the path becomes a rewrite prefix.
  const rawTarget = env.VITE_API_PROXY_TARGET || 'http://localhost:8000';
  const targetUrl = new URL(rawTarget.startsWith('http') ? rawTarget : `http://${rawTarget}`);
  const apiProxyHost = `${targetUrl.protocol}//${targetUrl.host}`;
  const apiProxyPrefix = targetUrl.pathname !== '/' ? targetUrl.pathname : '';
  // CANVAS_DEV_COOKIE: paste your canvas_bff_session cookie from dev01 here (or .env.local).
  // When set, the dev proxy injects it into every /v1 /api request so the remote BFF
  // at VITE_API_PROXY_TARGET authenticates you without needing a local backend.
  const canvasDevCookie = env.CANVAS_DEV_COOKIE || '';
  // VITE_NOTIF_PROXY_TARGET may include a path prefix (e.g. https://dev01.../riai/notification-service).
  const rawNotifTarget = env.VITE_NOTIF_PROXY_TARGET || 'http://localhost:8001';
  const notifTargetUrl = new URL(rawNotifTarget.startsWith('http') ? rawNotifTarget : `http://${rawNotifTarget}`);
  const notifProxyHost = `${notifTargetUrl.protocol}//${notifTargetUrl.host}`;
  const notifProxyPrefix = notifTargetUrl.pathname !== '/' ? notifTargetUrl.pathname : '';

  return {
    customLogger: logger,
    base: env.VITE_BASE_PATH || '/',
    plugins: [
      tailwindcss(),
      federationPlugin,
      legacyAuthShim(),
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
      // deps, so Rollup must resolve canvas-ui's imports from here, not riai-framework/.
      dedupe: [
        'react',
        'react-dom',
        'react-router-dom',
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
        '/v1':     silenced({ target: apiProxyHost, changeOrigin: true, ...(apiProxyPrefix && { rewrite: (p: string) => `${apiProxyPrefix}${p}` }) }, canvasDevCookie || undefined),
        '/api':    silenced({ target: apiProxyHost, changeOrigin: true, ...(apiProxyPrefix && { rewrite: (p: string) => `${apiProxyPrefix}${p}` }) }, canvasDevCookie || undefined),
        '/login':  silenced({ target: apiProxyHost, changeOrigin: true, ...(apiProxyPrefix && { rewrite: (p: string) => `${apiProxyPrefix}${p}` }) }),
        '/logout': silenced({ target: apiProxyHost, changeOrigin: true, ...(apiProxyPrefix && { rewrite: (p: string) => `${apiProxyPrefix}${p}` }) }),
        // Proxy EM remote so the browser sees it as same-origin (no CORS).
        // VITE_EM_REMOTE_URL should point to http://localhost:3000/__em_remote/remoteEntry.js
        '/__em_remote/': silenced({ target: 'http://localhost:5174', changeOrigin: true, rewrite: (path: string) => path.replace(/^\/__em_remote/, '') }),
        // Proxy Control Plane remote — same-origin so @module-federation/runtime can import it.
        // VITE_CP_REMOTE_URL should point to http://localhost:3000/__cp_remote/remoteEntry.js
        // No path rewrite — CP dev server sets base:'/__cp_remote' so assets live at that prefix.
        '/__cp_remote/': silenced({ target: 'http://localhost:5175', changeOrigin: true }),
        // Proxy Control Plane API — avoids collision with canvas's /v1 proxy (which goes to uat01).
        // CP app should set VITE_API_BASE_URL=/__cp_api when running inside canvas.
        '/__cp_api/': silenced({ target: 'http://localhost:8010', changeOrigin: true, rewrite: (path: string) => path.replace(/^\/__cp_api/, '') }),
        // Proxy CP's notification service — CP client uses baseURL '/notif-svc' (→ :8001).
        // Canvas has no /notif-svc route, so we forward it here to avoid silent 404s.
        // Only inject the BFF session cookie when the notif target is a remote host;
        // localhost:8001 doesn't recognise the dev01 cookie and will reject requests.
        '/notif-svc/': silenced({ target: notifProxyHost, changeOrigin: true, rewrite: (path: string) => path.replace(/^\/notif-svc/, notifProxyPrefix) }, notifProxyHost.includes('localhost') ? undefined : canvasDevCookie || undefined),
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
