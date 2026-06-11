import { resolve } from 'path';
import { fileURLToPath } from 'url';

import federation from '@originjs/vite-plugin-federation';
import react from '@vitejs/plugin-react';
import autoprefixer from 'autoprefixer';
import tailwindcss from 'tailwindcss';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

import { MICRO_FRONTEND_APPS } from './src/micro-frontends/registry';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const CANVAS_DEV_PORT = 3000;

function buildFederationRemotes() {
  const environmentBase = process.env.VITE_ENVIRONMENT_URL?.replace(/\/$/, '');

  return Object.fromEntries(
    MICRO_FRONTEND_APPS.map((app) => {
      const envKey = `VITE_MF_${app.remoteName.replace(/-/g, '_').toUpperCase()}_REMOTE_URL`;
      const fromEnv = process.env[envKey];
      const sameOriginPath = `${app.dev.proxyPath}${app.dev.remoteEntryPath}`;

      // Default: same-origin path so dev01/prod use the current host (not localhost baked in).
      // Override with VITE_MF_*_REMOTE_URL or VITE_ENVIRONMENT_URL when needed.
      const external =
        fromEnv || (environmentBase ? `${environmentBase}${sameOriginPath}` : sameOriginPath);

      return [
        app.remoteName,
        {
          external,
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
        target: app.dev.previewOrigin,
        changeOrigin: true,
        rewrite: (path: string) => path.replace(new RegExp(`^${app.dev.proxyPath}`), ''),
      },
    ]),
  );
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // Merge .env / .env.local into process.env so the proxy block below
  // can read VITE_API_PROXY_TARGET from .env.local — without this Vite
  // only injects VITE_-prefixed vars into import.meta.env at build, not
  // into process.env at config-load time.
  Object.assign(process.env, loadEnv(mode, __dirname, ''));
  return {
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [
    react(),
    federation({
      name: 'reinvent-canvas',
      filename: 'remoteEntry.js',
      exposes: {
        './canvasHostStore': './src/stores/canvasHostStore.ts',
      },
      remotes: buildFederationRemotes(),
      shared: {
        react: { singleton: true, requiredVersion: '^18.3.0', eager: true },
        'react-dom': { singleton: true, requiredVersion: '^18.3.0', eager: true },
        zustand: { requiredVersion: '^5.0.2' },
      } as Record<string, { requiredVersion?: string; singleton?: boolean; eager?: boolean }>,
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
  };
});
