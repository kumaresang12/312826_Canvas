import { init, loadRemote } from '@module-federation/runtime';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import * as ReactRouterDOM from 'react-router-dom';
import type { LoadedPlugin, PluginConfig, PluginModule } from '@riai/canvas-contracts';
import { componentOverrideRegistry } from '@riai/canvas-ui';

/**
 * Central registry for all plugins (guest apps) loaded into the shell.
 *
 * Phase 1 (pnpm workspace): plugins are registered at compile time via registerStatic().
 * Phase 2 (Module Federation): plugins are loaded at runtime via registerRemote().
 *
 * The registry fires change events when plugins are added/removed so that
 * reactive components (Sidebar, AppRoutes) can re-render without polling.
 */
class PluginRegistry {
  private plugins = new Map<string, LoadedPlugin>();
  private listeners: Array<() => void> = [];

  /**
   * Phase 1: register a plugin from a compiled workspace package.
   * The module is imported at build time and passed directly.
   */
  registerStatic(config: PluginConfig, module: PluginModule): LoadedPlugin {
    const loaded: LoadedPlugin = { config, module, isLoaded: true };
    this.plugins.set(config.id, loaded);

    if (module.componentOverrides) {
      for (const [name, component] of Object.entries(module.componentOverrides)) {
        componentOverrideRegistry.register(name, component, config.id);
      }
    }

    module.onLoad?.();
    this.notify();
    console.info(`[PluginRegistry] ✓ Static plugin registered: ${config.id}`);
    return loaded;
  }

  /**
   * Phase 2: load a plugin from a remote Module Federation URL.
   *
   * config.entryPoint must be the URL to the plugin's remoteEntry.js, e.g.:
   *   https://cdn.riai.ai/ump-brief/remoteEntry.js
   *
   * The remote plugin exposes './plugin' → its PluginModule default export.
   * React and ReactDOM are shared as singletons — the plugin re-uses the shell's
   * already-loaded React instance rather than shipping its own copy.
   *
   * Previously: injected a <script> tag and read window.PluginModule (global state,
   * no type safety, duplicate React). Now: typed ES module via @module-federation/runtime.
   */
  async registerRemote(config: PluginConfig): Promise<LoadedPlugin> {
    if (!config.entryPoint) {
      const failed: LoadedPlugin = {
        config,
        isLoaded: false,
        error: 'No entryPoint URL provided for remote plugin',
      };
      this.plugins.set(config.id, failed);
      return failed;
    }

    try {
      // Initialise the MF runtime for this remote. init() is idempotent —
      // calling it multiple times with the same name is safe.
      init({
        name: 'riai-shell',
        // type: 'module' — Vite/@module-federation builds an ESM remoteEntry, so the
        // runtime must load it via dynamic import(), not a classic <script> tag
        // (otherwise: "Cannot use import statement outside a module").
        remotes: [{ name: config.id, entry: config.entryPoint, type: 'module' }],
        shared: {
          react: {
            version: '18.3.1',
            lib: () => React,
            shareConfig: { singleton: true, requiredVersion: '^18.3.1' },
          },
          'react-dom': {
            version: '18.3.1',
            lib: () => ReactDOM,
            shareConfig: { singleton: true, requiredVersion: '^18.3.1' },
          },
          // AMS (temporary web bridge) uses useSession → react-router hooks in the remote bundle.
          'react-router-dom': {
            version: '6.28.0',
            lib: () => ReactRouterDOM,
            shareConfig: { singleton: true, requiredVersion: '^6.28.0' },
          },
        },
      });

      // loadRemote fetches remoteEntry.js, resolves the './plugin' expose,
      // and returns the ES module. The plugin's default export is the PluginModule.
      const remote = await loadRemote<{ default: PluginModule }>(`${config.id}/plugin`);
      if (!remote?.default) {
        throw new Error(`Remote plugin '${config.id}' did not export a default PluginModule`);
      }

      return this.registerStatic(config, remote.default);
    } catch (err) {
      const error = err instanceof Error ? err.message : 'Unknown error';
      const failed: LoadedPlugin = { config, isLoaded: false, error };
      this.plugins.set(config.id, failed);
      this.notify();
      console.error(`[PluginRegistry] ✗ Failed to load remote plugin ${config.id}:`, err);
      return failed;
    }
  }

  unregister(id: string): void {
    const plugin = this.plugins.get(id);
    if (!plugin) return;

    plugin.module?.onUnload?.();
    componentOverrideRegistry.unregisterPlugin(id);
    this.plugins.delete(id);
    this.notify();
    console.info(`[PluginRegistry] Unregistered plugin: ${id}`);
  }

  getAllPlugins(): LoadedPlugin[] {
    return Array.from(this.plugins.values());
  }

  getPlugin(id: string): LoadedPlugin | undefined {
    return this.plugins.get(id);
  }

  /** Subscribe to registry changes. Returns an unsubscribe function. */
  onChange(listener: () => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private notify(): void {
    this.listeners.forEach((l) => l());
  }
}

export const pluginRegistry = new PluginRegistry();

