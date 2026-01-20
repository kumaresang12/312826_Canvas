// @ts-ignore - Node.js built-in modules
import { resolve } from 'path';
import { fileURLToPath } from 'url';
// @ts-ignore - Node.js built-in modules

import react from '@vitejs/plugin-react';
import autoprefixer from 'autoprefixer';
import tailwindcss from 'tailwindcss';
import { defineConfig } from 'vite';

// Helper to resolve paths in ES modules

const __dirname = fileURLToPath(new URL('.', import.meta.url));

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': resolve(__dirname, './src'),
      // Use source files directly for canvas-core during development
      '@reinvention-ai/canvas-core': resolve(__dirname, '../library/index.ts'),
      // Resolve CSS imports from canvas-core
      '@reinvention-ai/canvas-core/styles': resolve(__dirname, '../library/styles/index.css'),
    },
    dedupe: ['react', 'react-dom'],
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
    postcss: {
      plugins: [tailwindcss, autoprefixer],
    },
    preprocessorOptions: {
      scss: {
        // Variables are imported directly in SCSS files using @use
      },
    },
  },
});
