import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = resolve(__dirname, '..');

// Test config for construct-ui. `@riai/canvas-*` resolve from node_modules (installed from
// CodeArtifact); only the legacy `../web` aliases remain. Co-located tests: `*.test.{ts,tsx}`
// next to the source they cover.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@reinvention-ai/canvas-core/styles': resolve(repoRoot, 'web/library/styles/index.css'),
      '@reinvention-ai/canvas-core': resolve(repoRoot, 'web/library/index.ts'),
      '@': resolve(repoRoot, 'web/src'),
    },
    dedupe: ['react', 'react-dom', 'react-router-dom'],
  },
  test: {
    globals: true,
    // node by default (pure logic); component tests (`*.test.tsx`) use jsdom.
    environment: 'node',
    environmentMatchGlobs: [['**/*.test.tsx', 'jsdom']],
    setupFiles: ['./vitest.setup.ts'],
    // Co-located tests in src/ and in plugins under packages/*.
    include: ['{src,packages}/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/**', 'packages/*/src/**'],
      exclude: ['**/*.test.{ts,tsx}', '**/*.d.ts'],
    },
  },
});
