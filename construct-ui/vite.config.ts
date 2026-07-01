import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import federation from '@originjs/vite-plugin-federation';
import { resolve, dirname, join, isAbsolute } from 'path';
import { fileURLToPath } from 'url';

// construct-ui consumes the RIAI framework from the sibling riai-framework/ SOURCE
// (no vendored copy, no npm install) — see spec/canvas-riai-separation-plan.md §4.
const __dirname = fileURLToPath(new URL('.', import.meta.url));

// Repo root (312826_Canvas) — the framework (../riai-framework) and the live legacy
// app (../web) are both resolved from source outside construct-ui/.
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
// legacy-notification-shim — N2 of the notification migration.
//
// Redirects the legacy web app's notification store and realtime hook imports to
// thin shims in packages/legacy/src/shims/notifications/ backed by the shell's
// @riai/canvas-shell/notifications implementation. The web/ UI components (Header,
// Sidebar, AppShell, NotificationCenter) are unchanged; they receive the shell store
// automatically. canvasHostStoreRegistry entry #14 ('notification') keeps working.
//
// See spec/notifications-migration.md §N2 for rationale.
// ─────────────────────────────────────────────────────────────────────────────
function legacyNotificationShim() {
  const webSrc = resolve(repoRoot, 'web/src').replace(/\\/g, '/');
  const shimDir = resolve(__dirname, 'packages/legacy/src/shims/notifications');
  const targets: Array<[string, string]> = [
    [`${webSrc}/stores/notificationStore`, resolve(shimDir, 'notificationStore.ts')],
    [`${webSrc}/hooks/useNotificationRealtime`, resolve(shimDir, 'useNotificationRealtime.ts')],
    // N3: redirect legacy NotificationCenter component import to RiaiNotificationPanel
    [`${webSrc}/components/NotificationCenter`, resolve(shimDir, 'panel.ts')],
  ];
  return {
    name: 'legacy-notification-shim',
    enforce: 'pre' as const,
    resolveId(source: string, importer: string | undefined) {
      if (!importer || !/notificationStore|useNotificationRealtime|NotificationCenter/.test(source)) return null;
      let abs: string;
      if (source.startsWith('@/')) abs = join(webSrc, source.slice(2));
      else if (source.startsWith('.')) abs = resolve(dirname(importer), source);
      else if (isAbsolute(source)) abs = source;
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
      external: process.env.VITE_MF_CANVASEMWEB_REMOTE_URL || '/riai/canvas-em-web/assets/remoteEntry.js',
      externalType: 'url',
      format: 'esm',
      from: 'vite',
    },
  },
  shared: {
    react:       { singleton: true, requiredVersion: '^18.3.0', eager: true },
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

export default defineConfig(({ mode }) => {
  // loadEnv reads from .env.local so VITE_API_PROXY_TARGET doesn't need to be
  // set as a system env var — just add it to .env.local.
  const env = loadEnv(mode, process.cwd(), '');
  const apiProxyTarget = env.VITE_API_PROXY_TARGET || process.env.VITE_API_PROXY_TARGET || 'http://localhost:8000';

  return {
  base: env.VITE_BASE_PATH || process.env.VITE_BASE_PATH || '/',
  plugins: [federationPlugin, legacyAuthShim(), legacyNotificationShim(), react(), bundleBuckets()],
  resolve: {
    alias: {
      // RIAI framework (the product's dependency) — from sibling source.
      // Subpath exports (e.g. @riai/canvas-shell/sidebar) must be listed BEFORE the
      // bare specifier so Vite's alias matcher sees the more-specific entry first.
      '@riai/canvas-contracts/api/chat':      resolve(__dirname, '../riai-framework/packages/shell-contracts/src/api/chat/index.ts'),
      '@riai/canvas-contracts/api/project':   resolve(__dirname, '../riai-framework/packages/shell-contracts/src/api/project/index.ts'),
      '@riai/canvas-contracts/api/favorites': resolve(__dirname, '../riai-framework/packages/shell-contracts/src/api/favorites/index.ts'),
      '@riai/canvas-contracts/sidebar':       resolve(__dirname, '../riai-framework/packages/shell-contracts/src/sidebar/index.ts'),
      '@riai/canvas-contracts':               resolve(__dirname, '../riai-framework/packages/shell-contracts/src/index.ts'),
      '@riai/canvas-shell/sidebar':           resolve(__dirname, '../riai-framework/packages/shell/src/sidebar/index.ts'),
      '@riai/canvas-shell/notifications':     resolve(__dirname, '../riai-framework/packages/shell/src/notifications/index.ts'),
      '@riai/canvas-shell':                   resolve(__dirname, '../riai-framework/packages/shell/src/index.ts'),
      '@riai/canvas-ui':                      resolve(__dirname, '../riai-framework/packages/ui/src/index.ts'),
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
    // NOTE: zustand is intentionally NOT deduped here. The shell resolves it from
    // riai-framework/packages/shell/node_modules; dedupe would force resolution from
    // construct-ui/node_modules which doesn't have it (separate workspace). Zustand
    // stores are independent closures — two instances with separate stores is fine.
    dedupe: ['react', 'react-dom', 'react-router-dom', '@module-federation/runtime'],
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
    // Proxy the legacy app's BFF/API calls to the backend in dev (backend on :8000).
    proxy: {
      '/v1':     { target: apiProxyTarget, changeOrigin: true },
      '/api':    { target: apiProxyTarget, changeOrigin: true },
      '/login':  { target: apiProxyTarget, changeOrigin: true },
      '/logout': { target: apiProxyTarget, changeOrigin: true },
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
