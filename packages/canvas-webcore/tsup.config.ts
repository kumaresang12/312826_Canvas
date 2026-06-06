import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts', 'src/marketplace/index.ts'],
  format: ['cjs', 'esm'],
  dts: true,
  sourcemap: true,
  clean: true,
  outDir: 'dist',
  target: 'es2022',
  external: ['react', 'react-dom', 'react-icons', '@riai/reusable-components', 'zustand'],
});
