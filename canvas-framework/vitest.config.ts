import { defineConfig } from 'vitest/config';
import { resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  test: {
    name: 'riai-canvas',
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['packages/*/src/**'],
    },
  },
  resolve: {
    alias: {
      // Mirror the shell's Vite aliases so tests can import packages from source
      '@canvas/ui': resolve(__dirname, 'packages/ui/src/index.ts'),
      '@canvas/contracts': resolve(__dirname, 'packages/shell-contracts/src/index.ts'),
      '@canvas/example-plugin': resolve(__dirname, 'packages/plugins/hello-world-plugin/src/index.tsx'),
      '@canvas/kitchen-sink': resolve(__dirname, 'packages/plugins/kitchen-sink-plugin/src/index.tsx'),
    },
  },
});
