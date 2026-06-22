import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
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
// legacy-micro-frontend-shim — Dashboard gallery / Canvas tabs → shell plugin registry.
//
// Redirects web/src/micro-frontends/MicroFrontendHost to construct-ui shims that
// render Phase 2 remotes via usePlugins() (@riai/contracts) instead of MF v1
// import('canvasEmWeb/EnterpriseMemoryAdminApp'). web/src is otherwise untouched.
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
// web/ uses @originjs/vite-plugin-federation to load micro-frontends at runtime
// (e.g. canvasEmWeb/EnterpriseMemoryAdminApp). That plugin is only present in
// web's own Vite config. When construct-ui hosts web source files, any dynamic
// import('canvasEmWeb/...') in web/src/micro-frontends/registry.ts would fail
// to resolve — blocking Vite's transformation of the whole JourneyPage chunk.
//
// This plugin intercepts any `remoteName/module` import that matches a known
// federation remote and returns a no-op stub so the rest of the module graph
// resolves cleanly. The enterprise-memory-admin feature simply won't render in
// construct-ui (expected — that micro-frontend is developed separately).
// ─────────────────────────────────────────────────────────────────────────────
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

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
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
    // Proxy the legacy app's BFF/API calls to the backend in dev (backend on :8000).
    proxy: {
      '/v1':     { target: process.env.VITE_API_PROXY_TARGET || 'http://localhost:8000', changeOrigin: true },
      '/api':    { target: process.env.VITE_API_PROXY_TARGET || 'http://localhost:8000', changeOrigin: true },
      '/login':  { target: process.env.VITE_API_PROXY_TARGET || 'http://localhost:8000', changeOrigin: true },
      '/logout': { target: process.env.VITE_API_PROXY_TARGET || 'http://localhost:8000', changeOrigin: true },
    },
  },
  build: {
    manifest: true,
    modulePreload: false,
    commonjsOptions: {
      include: [/canvas-core/, /node_modules/],
    },
  },
});
