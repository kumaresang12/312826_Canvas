import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts', 'src/runtime.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  sourcemap: true,
  // Keep all MF packages and Vite external — they are installed as dependencies
  // of this package and resolved at runtime, not bundled into the dist output.
  external: [
    'vite',
    '@vitejs/plugin-react',
    '@module-federation/vite',
    '@module-federation/runtime',
    'react',
    'react-dom',
    'react/jsx-runtime',
  ],
});
