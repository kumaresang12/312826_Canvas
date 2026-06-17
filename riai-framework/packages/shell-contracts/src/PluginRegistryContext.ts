import { createContext } from 'react';
import type { LoadedPlugin } from './plugin';

/**
 * React context for the live plugin registry, provided by @riai/canvas-shell's PluginRegistryProvider.
 *
 * Exported from shell-contracts so that guest plugins can inspect the registry
 * (e.g. for dev tooling, architecture dashboards) without importing from @riai/canvas-shell
 * directly — which would create a circular dependency in Phase 2 Module Federation.
 *
 * Plugins use the `usePlugins` hook from this package — never this context directly.
 *
 * The value updates reactively whenever a plugin is registered or unregistered.
 * In Phase 1 (static workspace plugins) this fires once at app startup after
 * PluginInitializer.initialize() completes.
 */
export const PluginRegistryContext = createContext<LoadedPlugin[]>([]);
