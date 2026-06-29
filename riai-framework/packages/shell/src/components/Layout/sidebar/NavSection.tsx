import React, { useEffect, useState } from 'react';
import { pluginRegistry } from '../../../services/PluginRegistry';
import type { LoadedPlugin } from '@riai/canvas-contracts';
import { SidebarNavItem } from '../SidebarNavItem';

interface NavItem {
  path: string;
  label: string;
  icon?: string;
}

function buildNavItems(plugins: LoadedPlugin[]): NavItem[] {
  return plugins
    .filter((p) => p.isLoaded && p.module?.routeManifest)
    .flatMap((p) =>
      p.module!.routeManifest!.routes
        .filter((r) => !r.bypassLayout && r.navLabel)
        .map((r) => ({ path: r.path, label: r.navLabel!, icon: r.navIcon })),
    );
}

/**
 * Top nav section: renders SidebarNavItem entries for all registered plugin routes
 * that have a navLabel. Extracted from Sidebar.tsx so the orchestrator can compose it.
 */
export const NavSection: React.FC = () => {
  const [navItems, setNavItems] = useState<NavItem[]>(() =>
    buildNavItems(pluginRegistry.getAllPlugins()),
  );

  useEffect(
    () => pluginRegistry.onChange(() => setNavItems(buildNavItems(pluginRegistry.getAllPlugins()))),
    [],
  );

  if (navItems.length === 0) return null;

  return (
    <>
      {navItems.map((item) => (
        <SidebarNavItem key={item.path} to={item.path} label={item.label} icon={item.icon} />
      ))}
    </>
  );
};
