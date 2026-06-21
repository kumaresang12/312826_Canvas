import { resolve } from 'path';
import { fileURLToPath } from 'url';

import { defineConfig } from 'vitest/config';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

// NOTE: `vitest run` resolves THIS file (it takes precedence over vite.config.ts).
// It must therefore carry the test-relevant slice of vite.config.ts: the shared
// setup (jest-dom matchers + afterEach cleanup) and the module aliases — without
// the module-federation plugin, which is build-only and not wanted in tests.
export default defineConfig({
  test: {
    passWithNoTests: true,
    globals: true,
    environment: 'jsdom',
    // Registers @testing-library/jest-dom matchers and, crucially, afterEach(cleanup)
    // so repeated renders across tests do not pile up in the jsdom document.
    setupFiles: ['./tests/setup.ts'],
  },
  resolve: {
    alias: {
      '@': resolve(__dirname, './src'),
      '@reinvention-ai/canvas-core': resolve(__dirname, './library/index.ts'),
      '@reinvention-ai/canvas-core/styles': resolve(__dirname, './library/styles/index.css'),
    },
    dedupe: ['react', 'react-dom'],
  },
});
