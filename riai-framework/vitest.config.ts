import { defineConfig } from 'vitest/config';
import { resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  test: {
    name: 'riai-canvas',
    globals: true,
    // Default node (fast; pure-logic + adapter unit tests). Component tests
    // (`*.test.tsx`) run in jsdom so React Testing Library can render them.
    environment: 'node',
    environmentMatchGlobs: [['**/*.test.tsx', 'jsdom']],
    setupFiles: ['./vitest.setup.ts'],
    // CO-LOCATED unit/component tests live next to their source in packages/*/src.
    // Central tests/ holds only cross-cutting suites (architecture, cli, bundle, e2e)
    // that aren't tied to a single source file. See docs/testing.md.
    include: ['packages/**/*.test.{ts,tsx}', 'tests/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov', 'json-summary'],
      reportsDirectory: './coverage',
      include: ['packages/*/src/**'],
      exclude: ['**/*.test.{ts,tsx}', '**/*.d.ts', '**/*.stories.tsx'],
      // Coverage ratchet: 40% now → 50% at v0.2 → 60% at v0.3 → 70% at v0.5 → 80% at v1.0
      // Update all vitest.config.ts files together when bumping.
      thresholds: {
        lines: 40,
        functions: 40,
        branches: 40,
        statements: 40,
      },
    },
  },
  resolve: {
    alias: {
      react: resolve(__dirname, 'packages/shell/node_modules/react'),
      'react-dom': resolve(__dirname, 'packages/shell/node_modules/react-dom'),
      // Mirror the shell's Vite aliases so tests can import packages from source
      '@riai/canvas-ui': resolve(__dirname, 'packages/ui/src/index.ts'),
      '@riai/canvas-contracts': resolve(__dirname, 'packages/shell-contracts/src/index.ts'),
      '@riai/canvas-example-plugin': resolve(__dirname, 'packages/plugins/hello-world-plugin/src/index.tsx'),
      '@riai/canvas-kitchen-sink': resolve(__dirname, 'packages/plugins/kitchen-sink-plugin/src/index.tsx'),
    },
  },
});
