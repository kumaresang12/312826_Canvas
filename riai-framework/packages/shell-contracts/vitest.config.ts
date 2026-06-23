import { defineConfig } from 'vitest/config';
import { resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  test: {
    name: '@riai/canvas-contracts',
    globals: true,
    environment: 'node',
    setupFiles: [resolve(__dirname, '../../vitest.setup.ts')],
    include: ['src/**/*.test.{ts,tsx}'],
    // Most src files are pure type declarations — v8 cannot instrument type-only exports.
    // Threshold is kept at 0 until runtime hooks/utilities are added; ratchet then.
    // Coverage ratchet: 0% now (types only) → revisit at v0.2 when hooks have implementations
    passWithNoTests: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov', 'json-summary'],
      reportsDirectory: './coverage',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['**/*.test.{ts,tsx}', '**/*.d.ts'],
      thresholds: { lines: 0, functions: 0, branches: 0, statements: 0 },
    },
  },
});
