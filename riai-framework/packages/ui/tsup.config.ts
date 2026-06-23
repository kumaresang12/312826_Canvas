import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  sourcemap: true,
  // CSS (styles.css → design tokens + reset) is injected by the built JS at runtime,
  // so consumers get the tokens automatically just by rendering <ThemeProvider> —
  // no separate CSS import needed (matches the source-consumption DX).
  injectStyle: true,
  external: ['react', 'react-dom', 'react/jsx-runtime'],
});
