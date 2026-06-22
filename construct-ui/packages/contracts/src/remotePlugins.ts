import type { ComponentType } from 'react';
import type { LoadedPlugin } from '@riai/canvas-contracts';

/**
 * Maps legacy `web` micro-frontend ids (Dashboard gallery / Canvas tabs) to
 * Phase 2 remote plugin ids loaded via VITE_CANVAS_PLUGINS + registerRemote().
 */
export const LEGACY_MICRO_FRONTEND_PLUGIN_IDS = {
  'enterprise-memory-admin': 'enterprise-memory-admin',
  'ams-dashboard': 'ams-dashboard',
} as const;

export type LegacyMicroFrontendId = keyof typeof LEGACY_MICRO_FRONTEND_PLUGIN_IDS;

/**
 * Resolve the embeddable React component from a remote plugin already registered
 * in the shell's plugin registry (via usePlugins()).
 *
 * Used by construct-ui legacy shims so Dashboard gallery / Canvas tabs render
 * MF v2 remotes without the old canvasEmWeb/EnterpriseMemoryAdminApp import.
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
