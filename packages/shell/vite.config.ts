import { resolve } from 'path';
import { fileURLToPath } from 'url';

import react from '@vitejs/plugin-react';
import autoprefixer from 'autoprefixer';
import tailwindcss from 'tailwindcss';
import { defineConfig } from 'vitest/config';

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
      '@reinvention-ai/canvas-core': resolve(__dirname, '../canvas-core/index.ts'),
      '@riai/reusable-components': resolve(__dirname, '../reusable-components/index.ts'),
      '@riai/reusable-components/styles': resolve(__dirname, '../reusable-components/styles/index.scss'),
      '@riai/shell-contracts': resolve(__dirname, '../shell-contracts/src/index.ts'),
      '@riai/canvas-webcore': resolve(__dirname, '../canvas-webcore/src'),
      '@riai/ump-brief': resolve(__dirname, '../ump-brief/src/index.ts'),
    },
    dedupe: ['react', 'react-dom'],
  },
  optimizeDeps: {
    exclude: ['@reinvention-ai/canvas-core', '@riai/reusable-components', '@riai/shell-contracts', '@riai/canvas-webcore', '@riai/ump-brief', 'y-monaco'],
    include: ['yjs'],
  },
  server: {
    port: 3000,
    open: true,
    hmr: true,
    watch: {
      usePolling: false,
      ignored: ['**/node_modules/**', '**/dist/**'],
    },
    proxy: {
      '/v1': {
        target: process.env.VITE_API_PROXY_TARGET || 'http://localhost:8000',
        changeOrigin: true,
      },
      '/api': {
        target: process.env.VITE_API_PROXY_TARGET || 'http://localhost:8000',
        changeOrigin: true,
      },
      '/login': {
        target: process.env.VITE_API_PROXY_TARGET || 'http://localhost:8000',
        changeOrigin: true,
      },
      '/logout': {
        target: process.env.VITE_API_PROXY_TARGET || 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    commonjsOptions: {
      include: [/canvas-core/, /@riai\/reusable-components/, /@riai\/canvas-webcore/, /@riai\/ump-brief/, /node_modules/],
    },
  },
  css: {
    postcss: {
      plugins: [tailwindcss, autoprefixer],
    },
    preprocessorOptions: {
      scss: {},
    },
  },
});
