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
    include: ['packages/**/*.test.{ts,tsx}', 'tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['packages/*/src/**'],
      exclude: ['**/*.test.{ts,tsx}', '**/*.d.ts'],
    },
  },
  resolve: {
    alias: {
      // Mirror the shell's Vite aliases so tests can import packages from source
      '@riai/canvas-ui': resolve(__dirname, 'packages/ui/src/index.ts'),
      '@riai/canvas-contracts': resolve(__dirname, 'packages/shell-contracts/src/index.ts'),
      '@riai/canvas-example-plugin': resolve(__dirname, 'packages/plugins/hello-world-plugin/src/index.tsx'),
      '@riai/canvas-kitchen-sink': resolve(__dirname, 'packages/plugins/kitchen-sink-plugin/src/index.tsx'),
    },
  },
});
