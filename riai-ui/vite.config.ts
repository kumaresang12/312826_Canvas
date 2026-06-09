import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import { fileURLToPath } from 'url';

// riai-ui consumes the Canvas framework from the sibling canvas-framework/ SOURCE
// (no vendored copy, no npm install) — see spec/canvas-riai-separation-plan.md §4.
const __dirname = fileURLToPath(new URL('.', import.meta.url));

function bundleBuckets() {
  function classify(id) {
    if (id.includes('/canvas/packages/') || id.includes('node_modules/@canvas/')) return 'canvas (framework)';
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
  plugins: [react(), bundleBuckets()],
  resolve: {
    alias: {
      '@canvas/contracts': resolve(__dirname, '../canvas-framework/packages/shell-contracts/src/index.ts'),
      '@canvas/ui':        resolve(__dirname, '../canvas-framework/packages/ui/src/index.ts'),
      '@canvas/shell':     resolve(__dirname, '../canvas-framework/packages/shell/src/index.ts'),
    },
    // The aliased framework source lives under canvas-framework/, which has its own
    // node_modules. Without dedupe, its `import 'react'` would resolve a SECOND React
    // copy (→ invalid hook calls). Force a single instance from riai-ui's node_modules.
    dedupe: ['react', 'react-dom', 'react-router-dom'],
  },
  build: {
    manifest: true,
    modulePreload: false,
  },
});
