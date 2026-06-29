import { useEffect, useState } from 'react';
import { pluginRegistry } from '../services/PluginRegistry';
import type { LoadedPlugin } from '@riai/canvas-contracts';

export interface FederatedSidebarItem {
  path: string;
  label: string;
  icon?: string;
}

function buildFederatedItems(plugins: LoadedPlugin[]): FederatedSidebarItem[] {
  return plugins
    .filter((p) => p.config.appearInSidebar && p.isLoaded)
    .map((p) => {
      const label = p.config.sidebarLabel ?? p.config.name;
      const icon = p.config.sidebarIcon;

      // Prefer the explicit sidebarHref; fall back to the first route in the manifest.
      const path =
        p.config.sidebarHref ??
        p.module?.routeManifest?.routes.find((r) => !r.bypassLayout)?.path ??
        '/';

      return { path, label, icon };
    });
}

/**
 * Returns plugins that have opted into the "Connected Apps" federated sidebar section
 * via `appearInSidebar: true` on their PluginConfig.
 */
export function useFederatedSidebar(): FederatedSidebarItem[] {
  const [items, setItems] = useState<FederatedSidebarItem[]>(() =>
    buildFederatedItems(pluginRegistry.getAllPlugins()),
  );

  useEffect(
    () => pluginRegistry.onChange(() => setItems(buildFederatedItems(pluginRegistry.getAllPlugins()))),
    [],
  );

  return items;
}
