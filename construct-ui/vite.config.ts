import { defineConfig, loadEnv, type ProxyOptions } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve, dirname, join, isAbsolute } from 'path';
import { fileURLToPath } from 'url';
import type { ClientRequest } from 'http';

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
// legacy-micro-frontend-shim — Dashboard gallery / Canvas tabs → shell plugin registry.
//
// Redirects web/src/micro-frontends/MicroFrontendHost to construct-ui shims that
// render Phase 2 remotes via usePlugins() + VITE_CANVAS_PLUGINS (@module-federation/runtime).
// web/src is otherwise untouched.
//
// See docs/specs/EnterpriseMemory-Federation-Migration-Spec.md
// ─────────────────────────────────────────────────────────────────────────────
function legacyMicroFrontendShim() {
  const webSrc = resolve(repoRoot, 'web/src').replace(/\\/g, '/');
  const shimPath = resolve(__dirname, 'packages/legacy/src/shims/micro-frontends/MicroFrontendHost.tsx');
  const needle = `${webSrc}/micro-frontends/MicroFrontendHost`;
  return {
    name: 'legacy-micro-frontend-shim',
    enforce: 'pre' as const,
    resolveId(source: string, importer: string | undefined) {
      if (!importer || !/MicroFrontendHost/.test(source)) return null;
      let abs: string;
      if (source.startsWith('@/')) abs = join(webSrc, source.slice(2));
      else if (source.startsWith('.')) abs = resolve(dirname(importer), source);
      else if (isAbsolute(source)) abs = source;
      else return null;
      const norm = abs.replace(/\\/g, '/').replace(/\.(t|j)sx?$/, '');
      if (norm === needle) return shimPath;
      return null;
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// stub-federation-remotes
//
// web/src/micro-frontends/registry.ts still declares MF v1 dynamic imports
// (canvasEmWeb/EnterpriseMemoryAdminApp). construct-ui loads EM via VITE_CANVAS_PLUGINS
// instead — see legacy-micro-frontend-shim above. This stub lets Vite resolve the legacy
// import in registry.ts without wiring @originjs/vite-plugin-federation (MF v1).
// ─────────────────────────────────────────────────────────────────────────────
// AMS MF v2 dev stub + proxy — see docs/specs/AmsDashboard-Federation-Migration-Spec.md §3.2
const FEDERATION_REMOTES = ['canvasEmWeb', 'amsDashboard'];
function stubFederationRemotes() {
  return {
    name: 'stub-federation-remotes',
    enforce: 'pre' as const,
    resolveId(id: string) {
      if (FEDERATION_REMOTES.some((r) => id === r || id.startsWith(r + '/'))) {
        return '\0virtual:federation-stub:' + id;
      }
      return null;
    },
    load(id: string) {
      if (id.startsWith('\0virtual:federation-stub:')) {
        return 'export default function FederatedStub() { return null; }\nexport { FederatedStub };';
      }
      return null;
    },
  };
}

/** Vite dev proxy → remote BFF (dev01 or local :8000). Injects dev01 session cookie when set. */
function createBffDevProxy(target: string, sessionCookie?: string): ProxyOptions {
  return {
    target,
    changeOrigin: true,
    secure: true,
    configure: (proxy) => {
      if (!sessionCookie) return;
      proxy.on('proxyReq', (proxyReq: ClientRequest) => {
        proxyReq.setHeader('Cookie', sessionCookie);
      });
    },
  };
}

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
  const env = loadEnv(mode, process.cwd(), '');
  const bffProxyTarget = env.VITE_API_PROXY_TARGET || 'http://localhost:8000';
  const sessionCookie = env.VITE_DEV_SESSION_COOKIE?.trim();
  const bffProxy = createBffDevProxy(bffProxyTarget, sessionCookie);
  const emPreviewOrigin = env.VITE_EM_PREVIEW_ORIGIN || 'http://localhost:5174';
  // EM backend lives on dev01 origin (not under /riai/canvas-backend). Parse from BFF target.
  const devOrigin = (() => {
    try {
      return new URL(bffProxyTarget).origin;
    } catch {
      return 'https://dev01.riai-le.accenture.com';
    }
  })();
  const emBackendProxy = createBffDevProxy(devOrigin, sessionCookie);

  return {
  base: env.VITE_BASE_PATH || '/',
  plugins: [stubFederationRemotes(), legacyAuthShim(), legacyMicroFrontendShim(), react(), bundleBuckets()],
  resolve: {
    alias: {
      // RIAI framework (the product's dependency) — from sibling source.
      '@riai/contracts':        resolve(__dirname, 'packages/contracts/src/index.ts'),
      '@riai/canvas-contracts': resolve(__dirname, '../riai-framework/packages/shell-contracts/src/index.ts'),
      '@riai/canvas-ui':        resolve(__dirname, '../riai-framework/packages/ui/src/index.ts'),
      '@riai/canvas-shell':     resolve(__dirname, '../riai-framework/packages/shell/src/index.ts'),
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
    // Same-origin /v1 /api /login /logout → dev01 BFF (or local :8000).
    // VITE_DEV_SESSION_COOKIE injects a dev01 canvas_bff_session on each proxied request
    // so localhost can call dev01 APIs without SSO cookie domain issues.
    proxy: {
      '/v1': bffProxy,
      '/api': bffProxy,
      '/login': bffProxy,
      '/logout': bffProxy,
      // EM MF v2 API — same-origin path for remote loaded on :3000 (avoids CORS to dev01).
      // Set VITE_EM_API_BASE_URL=/riai/canvas-em-backend in public/config.js (see k8s configmap).
      '/riai/canvas-em-backend': emBackendProxy,
      // EM MF v2 remote preview — same-origin path avoids CORS (localhost:3000 → :5174).
      // Point VITE_CANVAS_PLUGINS entryPoint at /riai/canvas-em-web/remoteEntry.js
      '/riai/canvas-em-web': {
        target: emPreviewOrigin,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/riai\/canvas-em-web/, ''),
      },
      // AMS MF v2 dev proxy — remote uses base `/riai/ams-dashboard/` on :5175; keep path as-is.
      '/riai/ams-dashboard': {
        target: 'http://localhost:5175',
        changeOrigin: true,
      },
    },
  },
  build: {
    manifest: true,
    modulePreload: false,
    commonjsOptions: {
      include: [/canvas-core/, /node_modules/],
    },
  },
};
});
