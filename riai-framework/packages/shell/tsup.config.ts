import { defineConfig } from 'tsup';

// Builds the @riai/canvas-shell LIBRARY surface (src/index.ts barrel) for npm publishing.
// The framework's own demo app (main.tsx / App.tsx / index.html) is NOT part of the
// published package — it's only used by `pnpm dev`.
export default defineConfig({
  entry: ['src/index.ts', 'src/sidebar/index.ts', 'src/notifications/index.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  sourcemap: true,
  external: [
    'react',
    'react-dom',
    'react/jsx-runtime',
    'react-router-dom',
    '@riai/canvas-ui',
    '@riai/canvas-contracts',
    '@module-federation/runtime',
  ],
});
