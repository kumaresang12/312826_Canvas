import type { pluginRegistry } from '@canvas/shell';

type PluginRegistry = typeof pluginRegistry;

/**
 * Register your Canvas plugins here.
 *
 * Phase 1 (static):
 *   import myPlugin from '@my-scope/my-plugin';
 *   registry.registerStatic({ id: '...', ... }, myPlugin);
 *
 * Phase 2 (remote MF, loaded at runtime from CDN):
 *   registry.registerRemote(config, 'https://cdn.example.com/plugin/remoteEntry.js');
 */
export function registerPlugins(_registry: PluginRegistry): void {
  // Add plugins here
}
