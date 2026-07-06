import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { federation } from '@module-federation/vite';

/**
 * @riai/canvas-federation — Vite config factory for Canvas plugins.
 *
 * External plugin teams install this package and call createPluginConfig()
 * in their vite.config.ts. It wires up Module Federation (Phase 2) so the
 * shell can dynamically load the plugin at runtime without bundling it.
 *
 * @example
 * ```ts
 * // my-plugin/vite.config.ts
 * import { createPluginConfig } from '@riai/canvas-federation';
 * export default createPluginConfig('my-plugin', './src/index.tsx');
 * ```
 *
 * Output: dist/remoteEntry.js  (Module Federation remote format)
 *
 * Shared React/ReactDOM are declared as singletons — the shell's copy is
 * reused at runtime so plugin bundles do NOT include their own React (~140 kB
 * saved per plugin).
 */
export function createPluginConfig(pluginId: string, entry: string) {
  return defineConfig({
    plugins: [
      react(),
      federation({
        name: pluginId,
        filename: 'remoteEntry.js',
        // DTS generation requires a clean tsc pass; disable by default to avoid
        // spurious library/ and .mf/ output in consumer repos.
        dts: false,
        exposes: {
          // The shell calls loadRemote(`${pluginId}/plugin`) to get the PluginModule
          './plugin': entry,
        },
        shared: {
          react: { singleton: true, requiredVersion: '^18.3.1' },
          'react-dom': { singleton: true, requiredVersion: '^18.3.1' },
          'react/jsx-runtime': { singleton: true, requiredVersion: '^18.3.1' },
        },
      }),
    ],
    build: {
      sourcemap: true,
      emptyOutDir: true,
    },
  });
}
