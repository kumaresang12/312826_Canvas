import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import { fileURLToPath } from 'url';

// riai-ui consumes the Canvas framework from the sibling canvas-framework/ SOURCE
// (no vendored copy, no npm install) — see spec/canvas-riai-separation-plan.md §4.
const __dirname = fileURLToPath(new URL('.', import.meta.url));

// Repo root (312826_Canvas) — needed because the framework (../canvas-framework) is
// resolved from source outside riai-ui/. The legacy app now lives INSIDE riai-ui
// (packages/legacy), so it doesn't need this.
const repoRoot = resolve(__dirname, '..');

function bundleBuckets() {
  function classify(id) {
    if (id.includes('/canvas-framework/packages/') || id.includes('node_modules/@canvas/')) return 'canvas (framework)';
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
  plugins: [react(), bundleBuckets()],
  resolve: {
    alias: {
      // Canvas framework (the product's dependency) — from sibling source.
      '@canvas/contracts': resolve(__dirname, '../canvas-framework/packages/shell-contracts/src/index.ts'),
      '@canvas/ui':        resolve(__dirname, '../canvas-framework/packages/ui/src/index.ts'),
      '@canvas/shell':     resolve(__dirname, '../canvas-framework/packages/shell/src/index.ts'),
      // Legacy product (the live `web` app) — referenced from ../web SOURCE so `web`
      // stays the single source of truth (teams keep working there; riai-ui reflects it).
      // INTERIM: pages get migrated into real @canvas plugins; web is deleted only at the
      // end. See packages/legacy/README.md.
      // `@reinvention-ai/canvas-core` must come BEFORE `@` so it isn't shadowed.
      '@reinvention-ai/canvas-core/styles': resolve(repoRoot, 'web/library/styles/index.css'),
      '@reinvention-ai/canvas-core': resolve(repoRoot, 'web/library/index.ts'),
      '@': resolve(repoRoot, 'web/src'),
    },
    // Framework + legacy source live in sibling folders that each have their own
    // node_modules. Without dedupe, their `import 'react'`/'react-router-dom' would
    // resolve duplicate copies (→ invalid hook calls / two Router contexts). Force a
    // single instance from riai-ui's node_modules.
    dedupe: ['react', 'react-dom', 'react-router-dom'],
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
    fs: {
      // Allow serving the framework + legacy source from outside riai-ui/.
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
