import { resolve } from 'path';
import { fileURLToPath } from 'url';

import react from '@vitejs/plugin-react';
import autoprefixer from 'autoprefixer';
import tailwindcss from 'tailwindcss';
import { defineConfig } from 'vitest/config';

// Helper to resolve paths in ES modules

const __dirname = fileURLToPath(new URL('.', import.meta.url));

// https://vitejs.dev/config/
export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    css: true,
    include: ['tests/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      reportsDirectory: './coverage',
    },
  },
  resolve: {
    alias: {
      '@': resolve(__dirname, './src'),
      // Use source files directly for canvas-core during development
      '@reinvention-ai/canvas-core': resolve(__dirname, './library/index.ts'),
      // Resolve CSS imports from canvas-core
      '@reinvention-ai/canvas-core/styles': resolve(__dirname, './library/styles/index.css'),
    },
    dedupe: ['react', 'react-dom'],
  },
  optimizeDeps: {
    exclude: ['@reinvention-ai/canvas-core'],
  },
  server: {
    port: 3000,
    open: true,
    hmr: true,
    watch: {
      usePolling: false,
      ignored: ['**/node_modules/**', '**/dist/**'],
    },
    // Proxy /v1 and /api to backend (backend must be running on port 8000)
    proxy: {
      // FastAPI is mounted with a ROOT_PATH of /riai/canvas-backend in development
      // Rewrite requests so frontend can call /v1/... while backend expects
      // /riai/canvas-backend/v1/...
      '/v1': {
        target: process.env.VITE_API_PROXY_TARGET || 'http://localhost:8000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/v1/, '/riai/canvas-backend/v1'),
      },
      '/api': {
        target: process.env.VITE_API_PROXY_TARGET || 'http://localhost:8000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, '/riai/canvas-backend/api'),
      },
    },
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
