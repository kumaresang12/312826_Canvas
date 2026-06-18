import { defineConfig } from 'tsup';

// Builds the @riai/canvas-shell LIBRARY surface for npm publishing. Two entries:
//   - src/index.ts      → the full host (the "." export)
//   - src/chat/index.ts → the standalone chat feature (the "./chat" export, host-free)
// Separate entry bundles mean importing "@riai/canvas-shell/chat" never pulls in the host.
// The framework's own demo app (main.tsx / App.tsx / index.html) is NOT part of the
// published package — it's only used by `pnpm dev`.
export default defineConfig({
  entry: ['src/index.ts', 'src/chat/index.ts'],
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
    'zustand',
  ],
});
