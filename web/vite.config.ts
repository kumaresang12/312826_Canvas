import { resolve } from 'path';
import { fileURLToPath } from 'url';

import federation from '@originjs/vite-plugin-federation';
import react from '@vitejs/plugin-react';
import autoprefixer from 'autoprefixer';
import tailwindcss from 'tailwindcss';
import { defineConfig } from 'vitest/config';

import { MICRO_FRONTEND_APPS } from './src/micro-frontends/registry';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const CANVAS_DEV_PORT = 3000;

function buildFederationRemotes() {
  return Object.fromEntries(
    MICRO_FRONTEND_APPS.map((app) => {
      const envKey = `VITE_MF_${app.remoteName.toUpperCase()}_REMOTE_URL`;
      const fromEnv = process.env[envKey];
      const localEntry = `http://localhost:${CANVAS_DEV_PORT}${app.dev.proxyPath}${app.dev.remoteEntryPath}`;

      return [
        app.remoteName,
        {
          external: fromEnv || localEntry,
          externalType: 'url' as const,
          format: 'esm' as const,
          from: 'vite' as const,
        },
      ];
    }),
  );
}

function buildMicroFrontendDevProxy() {
  return Object.fromEntries(
    MICRO_FRONTEND_APPS.map((app) => [
      app.dev.proxyPath,
      {
        target: process.env[`VITE_MF_${app.remoteName.toUpperCase()}_PREVIEW_TARGET`] || app.dev.previewOrigin,
        changeOrigin: true,
        rewrite: (path: string) => path.replace(new RegExp(`^${app.dev.proxyPath}`), ''),
      },
    ]),
  );
}

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [
    react(),
    federation({
      name: 'reinvent-canvas',
      remotes: buildFederationRemotes(),
      shared: {
        react: { requiredVersion: '^18.3.0' },
        'react-dom': { requiredVersion: '^18.3.0' },
      },
    }),
  ],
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
      '@reinvention-ai/canvas-core': resolve(__dirname, './library/index.ts'),
      '@reinvention-ai/canvas-core/styles': resolve(__dirname, './library/styles/index.css'),
    },
    dedupe: ['react', 'react-dom'],
  },
  optimizeDeps: {
    exclude: ['@reinvention-ai/canvas-core', 'y-monaco', 'canvasEmWeb/EnterpriseMemoryAdminApp'],
  },
  server: {
    port: CANVAS_DEV_PORT,
    open: true,
    hmr: true,
    watch: {
      usePolling: false,
      ignored: ['**/node_modules/**', '**/dist/**'],
    },
    proxy: {
      ...buildMicroFrontendDevProxy(),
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
    target: 'esnext',
    commonjsOptions: {
      include: [/canvas-core/, /node_modules/],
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
