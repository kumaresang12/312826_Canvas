import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['index.ts', 'types.ts'],
  format: ['cjs', 'esm'],
  dts: true,
  splitting: true,
  sourcemap: true,
  clean: true,
  treeshake: true,
  minify: false,
  outDir: 'dist',
  target: 'es2022',
  external: ['react', 'react-dom'],
  loader: {
    '.scss': 'css'
  }
});
