import { useMemo } from 'react';
import { usePlugins } from '@riai/canvas-contracts';
import type { LoadedPlugin } from '@riai/canvas-contracts';

export interface FederatedSidebarItem {
  id: string;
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

      return { id: p.config.id, path, label, icon };
    });
}

/**
 * Returns plugins that have opted into the "Connected Apps" federated sidebar section
 * via `appearInSidebar: true` on their PluginConfig.
 */
export function useFederatedSidebar(): FederatedSidebarItem[] {
  const plugins = usePlugins();
  return useMemo(() => buildFederatedItems(plugins), [plugins]);
}
