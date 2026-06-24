import type { ComponentType } from 'react';
import type { LoadedPlugin } from '@riai/canvas-contracts';

/**
 * Legacy bridge helpers — maps `web` micro-frontend ids (dashboard gallery / Canvas tabs)
 * to remote plugin ids loaded via VITE_CANVAS_PLUGINS + registerRemote().
 *
 * Lives in @riai/legacy (not @riai/contracts). Delete when gallery/tabs use
 * usePlugins() directly — see construct-ui/docs/CLEANUP-CHECKLIST.md.
 */
export const LEGACY_MICRO_FRONTEND_PLUGIN_IDS = {
  'enterprise-memory-admin': 'enterprise-memory-admin',
  'ams-dashboard': 'ams-dashboard',
} as const;

export type LegacyMicroFrontendId = keyof typeof LEGACY_MICRO_FRONTEND_PLUGIN_IDS;

/**
 * Resolve the embeddable React component from a remote plugin already registered
 * in the shell's plugin registry (via usePlugins()).
 */
export function getPluginEmbedComponent(
  plugins: LoadedPlugin[],
  pluginId: string,
): ComponentType | null {
  const loaded = plugins.find((p) => p.config.id === pluginId && p.isLoaded && p.module);
  const routes = loaded?.module?.routeManifest?.routes;
  if (!routes?.length) return null;
  return routes[0].component ?? null;
}
