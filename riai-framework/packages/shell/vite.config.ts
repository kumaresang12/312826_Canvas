import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { federation } from '@module-federation/vite';
import { resolve } from 'path';
import { fileURLToPath } from 'url';
import { readFileSync, readdirSync, existsSync } from 'fs';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

// ── Auto-discover plugins from packages/plugins/*/plugin.config.json ──────────
// Adding a new plugin only requires:
//   1. Create packages/plugins/my-plugin/ with a plugin.config.json (use: canvas new plugin <name>)
//   2. Register it in PluginInitializer.ts via await import('@riai/canvas-my-plugin')
// No manual vite.config.ts edits needed — manualChunks and aliases pick it up.
const PLUGINS_DIR = resolve(__dirname, '../plugins');

interface PluginConfigFile {
  id: string;
  name: string;
}

// Storybook loads this config in its own Node process (it sets STORYBOOK=true).
// Module Federation injects virtual host-init entries that Storybook's build
// can't resolve, so it's disabled under Storybook — the chat stories don't need
// it. The normal dev/build path is unaffected.
const isStorybook = process.env.STORYBOOK === 'true';

const discoveredPlugins = readdirSync(PLUGINS_DIR, { withFileTypes: true })
  .filter(d => d.isDirectory() && d.name !== 'node_modules')
  .flatMap(d => {
    const configPath = resolve(PLUGINS_DIR, d.name, 'plugin.config.json');
    if (!existsSync(configPath)) return [];
    const cfg = JSON.parse(readFileSync(configPath, 'utf8')) as PluginConfigFile;
    return [{ id: cfg.id, dir: d.name }];
  });

export default defineConfig({
  plugins: [
    react(),
    // Phase 2 — Module Federation host.
    // Remotes are empty here: the shell registers remote plugins at runtime via
    // PluginRegistry.registerRemote(), which calls @module-federation/runtime init().
    // Shared React/ReactDOM are declared as singletons so remote plugin bundles
    // never ship their own copy — they re-use the version already in memory.
    ...(isStorybook
      ? []
      : [
          federation({
            name: 'riai-shell',
            remotes: {},
            shared: {
              react: { singleton: true, requiredVersion: '^18.3.1' },
              'react-dom': { singleton: true, requiredVersion: '^18.3.1' },
              'react/jsx-runtime': { singleton: true, requiredVersion: '^18.3.1' },
            },
          }),
        ]),
  ],
  resolve: {
    alias: {
      // Resolve workspace packages from source during dev + build
      // This removes the need to pre-build @riai/canvas-ui or @riai/canvas-contracts
      '@riai/canvas-ui': resolve(__dirname, '../ui/src/index.ts'),
      '@riai/canvas-contracts': resolve(__dirname, '../shell-contracts/src/index.ts'),
      // Plugin aliases are auto-generated from plugin.config.json — no manual edit needed
      ...Object.fromEntries(
        discoveredPlugins.map(({ id, dir }) => {
          // Look up the package name from the plugin's package.json
          const pkgJsonPath = resolve(PLUGINS_DIR, dir, 'package.json');
          let pkgName = `@riai/canvas-${id}`;
          try {
            const pkg = JSON.parse(require('fs').readFileSync(pkgJsonPath, 'utf-8'));
            if (pkg.name) pkgName = pkg.name;
          } catch { /* fall back to @riai/canvas-${id} */ }
          return [pkgName, resolve(PLUGINS_DIR, dir, 'src/index.tsx')];
        })
      ),
    },
  },
  server: {
    port: 3000,
    strictPort: true,
    // Vite 6: cors defaults to false (was true in v5). The proxy below keeps BFF
    // calls same-origin, so this is the correct setting.
    cors: false,
    // Proxy the BFF auth/API routes to the backend in dev so the browser only
    // talks to localhost (same-origin) and the session cookie is first-party —
    // no CORS or third-party-cookie problems. Target is overridable:
    //   VITE_API_PROXY_TARGET=https://dev01.riai-le.accenture.com/riai/canvas-backend
    // (default: a local backend on :8000). Mirrors web/vite.config.ts.
    // NOTE: to use the proxy, leave VITE_CANVAS_API_URL UNSET so the adapter
    // calls relative URLs (/v1/auth/me, /login, /logout) that hit the proxy.
    proxy: (() => {
      const target = process.env.VITE_API_PROXY_TARGET || 'http://localhost:8000';
      const opts = { target, changeOrigin: true, secure: false };
      return {
        '/v1': opts,
        '/login': opts,
        '/logout': opts,
      };
    })(),
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    // Generates dist/.vite/manifest.json — consumed by the bundle boundary tests
    manifest: true,
    rollupOptions: {
      output: {
        // Named chunks so bundle contents are auditable in CI and in the visualizer.
        // Plugin chunk names are auto-discovered from plugin.config.json — no manual
        // edits needed when adding a new plugin.
        manualChunks(id) {
          if (id.includes('node_modules/react-dom')) return 'vendor-react';
          if (id.includes('node_modules/react-router')) return 'vendor-router';
          for (const { id: pluginId } of discoveredPlugins) {
            if (id.includes(pluginId)) return `plugin-${pluginId}`;
          }
        },
      },
    },
  },
});
