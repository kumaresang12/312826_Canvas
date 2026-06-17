import { defineConfig } from 'vitest/config';
import { resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  test: {
    name: '@riai/canvas-example-plugin',
    globals: true,
    environment: 'node',
    environmentMatchGlobs: [['**/*.test.tsx', 'jsdom']],
    setupFiles: [resolve(__dirname, '../../../vitest.setup.ts')],
    include: ['src/**/*.test.{ts,tsx}'],
    passWithNoTests: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov', 'json-summary'],
      reportsDirectory: './coverage',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['**/*.test.{ts,tsx}', '**/*.d.ts', '**/*.stories.tsx'],
      // Coverage ratchet: 40% now → 50% at v0.2 → 60% at v0.3 → 70% at v0.5 → 80% at v1.0
      // Update all vitest.config.ts files together when bumping.
      thresholds: { lines: 40, functions: 40, branches: 40, statements: 40 },
    },
  },
  resolve: {
    alias: {
      // Resolve workspace deps from source so dist/ does not need to be built
      '@riai/canvas-ui': resolve(__dirname, '../../ui/src/index.ts'),
      '@riai/canvas-contracts': resolve(__dirname, '../../shell-contracts/src/index.ts'),
    },
  },
});
