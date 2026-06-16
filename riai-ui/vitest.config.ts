import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = resolve(__dirname, '..');

// Test config for riai-ui. Mirrors vite.config.ts's aliases so tests resolve the same
// imports (the framework from source, the legacy app from ../web). Same co-location
// convention as canvas-framework: `*.test.{ts,tsx}` next to the source it covers.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@riai/canvas-contracts': resolve(__dirname, '../canvas-framework/packages/shell-contracts/src/index.ts'),
      '@riai/canvas-ui': resolve(__dirname, '../canvas-framework/packages/ui/src/index.ts'),
      '@riai/canvas-shell': resolve(__dirname, '../canvas-framework/packages/shell/src/index.ts'),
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
