import { resolve } from 'path';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    css: true,
    include: ['tests/**/*.test.{ts,tsx}'],
  },
  resolve: {
    alias: {
      '@': resolve(__dirname, './src'),
      // Use source files directly for canvas-core during development
      '@reinvention-ai/canvas-core': resolve(__dirname, '../src/index.ts'),
      // Resolve CSS imports from canvas-core
      '@reinvention-ai/canvas-core/styles': resolve(__dirname, '../src/styles/index.css'),
    },
  },
  optimizeDeps: {
    exclude: ['@reinvention-ai/canvas-core'],
  },
  server: {
    port: 3000,
    open: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    commonjsOptions: {
      include: [/canvas-core/, /node_modules/],
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        // Variables are imported directly in SCSS files using @use
      },
    },
  },
});
