/**
 * analyze-build.mjs
 *
 * Runs `pnpm build:analyze` to produce the bundle treemap visualiser.
 * Builds the shell with rollup-plugin-visualizer enabled, writes
 * dist/bundle-report.html, then opens it.
 *
 * Kept as a separate script (not in vite.config.ts) because
 * rollup-plugin-visualizer is ESM-only and vite.config.ts is bundled as CJS.
 */

import { build } from 'vite';
import { visualizer } from 'rollup-plugin-visualizer';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import { fileURLToPath } from 'url';
import { exec } from 'child_process';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const root = resolve(__dirname, '..');

await build({
  root,
  plugins: [
    react(),
    visualizer({
      open: false,
      filename: 'dist/bundle-report.html',
      gzipSize: true,
      brotliSize: true,
      template: 'treemap',
    }),
  ],
  build: {
    outDir: 'dist',
    sourcemap: true,
    manifest: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react-dom'))    return 'vendor-react';
          if (id.includes('node_modules/react-router')) return 'vendor-router';
          if (id.includes('hello-world-plugin'))        return 'plugin-hello-world';
          if (id.includes('kitchen-sink-plugin'))       return 'plugin-kitchen-sink';
        },
      },
    },
  },
  resolve: {
    alias: {
      '@riai/ui':               resolve(root, '../ui/src/index.ts'),
      '@riai/shell-contracts':  resolve(root, '../shell-contracts/src/index.ts'),
      '@riai/hello-world-plugin': resolve(root, '../plugins/hello-world-plugin/src/index.tsx'),
      '@riai/kitchen-sink-plugin': resolve(root, '../plugins/kitchen-sink-plugin/src/index.tsx'),
    },
  },
});

exec('open dist/bundle-report.html', { cwd: root });
console.log('[analyze] Opened dist/bundle-report.html');
