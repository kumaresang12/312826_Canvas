import { pluginRegistry } from './PluginRegistry';
import { getConfig } from '../config/runtime';
import type { PluginConfig, PluginModule } from '@riai/canvas-contracts';

/**
 * Initialises all plugins at app startup.
 *
 * PHASE 1 (pnpm workspace — compile time):
 *   Plugins are imported as workspace packages and registered via registerStatic().
 *   To add a new Phase 1 plugin:
 *     1. Create packages/plugins/my-plugin/ workspace package
 *     2. Add "@riai/canvas-my-plugin": "workspace:*" to shell's package.json
 *     3. Import and register it below in registerStaticPlugins()
 *
 * PHASE 2 (Module Federation — runtime):
 *   Comment out registerStaticPlugins() and enable registerRemotePlugins().
 *   Plugin team ships their own build; shell reads URLs from VITE_CANVAS_PLUGINS config.
 */
export const pluginInitializer = {
  async initialize(): Promise<void> {
    await this.registerStaticPlugins();   // Phase 1 — pnpm workspace (always runs)
    await this.registerRemotePlugins();   // Phase 2 — Module Federation (no-op if VITE_CANVAS_PLUGINS not set)
  },

  async registerStaticPlugins(): Promise<void> {
    // --- Register Phase 1 workspace plugins below ---
    try {
      const { default: helloWorldModule } = (await import(
        '@riai/canvas-example-plugin'
      )) as { default: PluginModule };

      const config: PluginConfig = {
        id: helloWorldModule.id,
        name: 'Hello World Plugin',
        version: '0.0.1',
        metadata: {
          author: 'RIAI Team',
          description: 'Skeleton guest plugin demonstrating the Shell + Guest architecture',
          icon: '👋',
        },
      };

      pluginRegistry.registerStatic(config, helloWorldModule);
    } catch (err) {
      console.warn('[PluginInitializer] hello-world-plugin not available:', err);
    }

    try {
      const { default: kitchenSinkModule } = (await import(
        '@riai/canvas-kitchen-sink'
      )) as { default: PluginModule };

      const config: PluginConfig = {
        id: kitchenSinkModule.id,
        name: 'Contract Showcase Plugin',
        version: '0.0.1',
        metadata: {
          author: 'RIAI Team',
          description: 'Live examples of every PluginModule contract feature: multiple routes, useAuth, requiredGroups, bypassLayout',
          icon: '🔬',
        },
      };

      pluginRegistry.registerStatic(config, kitchenSinkModule);
    } catch (err) {
      console.warn('[PluginInitializer] kitchen-sink-plugin not available:', err);
    }

    // Add more Phase 1 plugins here as the monorepo grows:
    // e.g. import umpBriefModule from '@riai/canvas-ump-brief';
    //      pluginRegistry.registerStatic({ id: 'ump-brief', ... }, umpBriefModule);
  },

  async registerRemotePlugins(): Promise<void> {
    await registerConfiguredRemotePlugins();
  },
};

/**
 * Loads Phase 2 plugins from VITE_CANVAS_PLUGINS (Module Federation remotes).
 * Host apps that register static plugins themselves call this after their own
 * registration — no workspace plugin imports required.
 */
export async function registerConfiguredRemotePlugins(): Promise<void> {
  const raw = getConfig('VITE_CANVAS_PLUGINS');
  if (!raw) return;
  let configs: PluginConfig[];
  try {
    configs = JSON.parse(raw) as PluginConfig[];
  } catch {
    console.warn('[Canvas] VITE_CANVAS_PLUGINS is not valid JSON — ignoring.');
    return;
  }
  await Promise.allSettled(configs.map((c) => pluginRegistry.registerRemote(c)));
}
