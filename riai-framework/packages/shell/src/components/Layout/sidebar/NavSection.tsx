import React, { useMemo } from 'react';
import { usePlugins } from '@riai/canvas-contracts';
import type { LoadedPlugin } from '@riai/canvas-contracts';
import { SidebarNavItem } from '../SidebarNavItem';

interface NavItem {
  path: string;
  label: string;
  icon?: string;
}

type LoadedWithManifest = LoadedPlugin & {
  module: NonNullable<LoadedPlugin['module']> & {
    routeManifest: NonNullable<NonNullable<LoadedPlugin['module']>['routeManifest']>;
  };
};

function hasManifest(p: LoadedPlugin): p is LoadedWithManifest {
  return p.isLoaded && !!p.module?.routeManifest;
}

function buildNavItems(plugins: LoadedPlugin[]): NavItem[] {
  return plugins
    .filter(hasManifest)
    .flatMap((p) =>
      p.module.routeManifest.routes
        .filter((r) => !r.bypassLayout && r.navLabel)
        .map((r) => ({ path: r.path, label: r.navLabel!, icon: r.navIcon })),
    );
}

/**
 * Top nav section: renders SidebarNavItem entries for all registered plugin routes
 * that have a navLabel. Extracted from Sidebar.tsx so the orchestrator can compose it.
 */
export const NavSection: React.FC = () => {
  const plugins = usePlugins();
  const navItems = useMemo(() => buildNavItems(plugins), [plugins]);

  if (navItems.length === 0) return null;

  return (
    <>
      {navItems.map((item) => (
        <SidebarNavItem key={item.path} to={item.path} label={item.label} icon={item.icon} />
      ))}
    </>
  );
};
