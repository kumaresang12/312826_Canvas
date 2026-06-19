import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  sourcemap: true,
  // Build-time tooling consumed in a consumer's vite.config — keep it external.
  external: ['vite', '@vitejs/plugin-react', '@module-federation/vite'],
});
