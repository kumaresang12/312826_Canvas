// import { resolve } from 'path';
// import { fileURLToPath } from 'url';

// import react from '@vitejs/plugin-react';
// import autoprefixer from 'autoprefixer';
// import tailwindcss from 'tailwindcss';
// import { defineConfig } from 'vitest/config';

// // Helper to resolve paths in ES modules

// const __dirname = fileURLToPath(new URL('.', import.meta.url));

// // https://vitejs.dev/config/
// export default defineConfig({
//   base: process.env.VITE_BASE_PATH || '/',
//   plugins: [react()],
//   test: {
//     globals: true,
//     environment: 'jsdom',
//     setupFiles: ['./tests/setup.ts'],
//     css: true,
//     include: ['tests/**/*.test.{ts,tsx}'],
//     coverage: {
//       provider: 'v8',
//       reporter: ['text', 'json', 'html'],
//       reportsDirectory: './coverage',
//     },
//   },
//   resolve: {
//     alias: {
//       '@': resolve(__dirname, './src'),
//       // Use source files directly for canvas-core during development
//       '@reinvention-ai/canvas-core': resolve(__dirname, './library/index.ts'),
//       // Resolve CSS imports from canvas-core
//       '@reinvention-ai/canvas-core/styles': resolve(__dirname, './library/styles/index.css'),
//     },
//     dedupe: ['react', 'react-dom'],
//   },
//   optimizeDeps: {
//     exclude: ['@reinvention-ai/canvas-core', 'y-monaco'],
//     include: ['yjs'],
//   },
//   server: {
//     port: 3000,
//     open: true,
//     hmr: true,
//     watch: {
//       usePolling: false,
//       ignored: ['**/node_modules/**', '**/dist/**'],
//     },
//     // Proxy BFF/API routes to backend (backend must be running on port 8000)
//     proxy: {
//       '/v1': {
//         target: process.env.VITE_API_PROXY_TARGET || 'http://localhost:8000',
//         changeOrigin: true,
//       },
//       '/api': {
//         target: process.env.VITE_API_PROXY_TARGET || 'http://localhost:8000',
//         changeOrigin: true,
//       },
//       '/login': {
//         target: process.env.VITE_API_PROXY_TARGET || 'http://localhost:8000',
//         changeOrigin: true,
//       },
//       '/logout': {
//         target: process.env.VITE_API_PROXY_TARGET || 'http://localhost:8000',
//         changeOrigin: true,
//       },
//     },
//   },
//   build: {
//     outDir: 'dist',
//     sourcemap: true,
//     commonjsOptions: {
//       include: [/canvas-core/, /node_modules/],
//     },
//   },
//   css: {
//     postcss: {
//       plugins: [tailwindcss, autoprefixer],
//     },
//     preprocessorOptions: {
//       scss: {
//         // Variables are imported directly in SCSS files using @use
//       },
//     },
//   },
// });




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
    exclude: ['@reinvention-ai/canvas-core', 'y-monaco'],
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
    // Proxy BFF/API routes to backend (backend must be running on port 8000)
    proxy: {
      '/v1': {
        target: process.env.VITE_API_PROXY_TARGET || 'http://localhost:8000',
        changeOrigin: true,
      },
      '/api': {
        target: process.env.VITE_API_PROXY_TARGET || 'http://localhost:8000',
        changeOrigin: true,
      },
      '/auth': {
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
      '/notification': {
        target: 'https://dev01.riai-le.accenture.com',
        changeOrigin: true,
        ws: true,
        rewrite: (path) => path.replace('/notification', '/riai/notification-service'),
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
