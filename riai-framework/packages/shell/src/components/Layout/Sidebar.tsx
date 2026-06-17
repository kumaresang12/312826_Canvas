import React, { useEffect, useState } from 'react';
import { Sidebar as UiSidebar } from '@riai/canvas-ui';
import type { SidebarUser } from '@riai/canvas-ui';
import type { LoadedPlugin } from '@riai/canvas-contracts';
import { pluginRegistry } from '../../services/PluginRegistry';
import { useAuth } from '../../hooks/useAuth';
import { useNavigate } from 'react-router-dom';
import { ROUTE_PATHS } from '../../router/paths';
import { SidebarNavItem } from './SidebarNavItem';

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
 * Shell sidebar — wires the dumb @riai/canvas-ui Sidebar to the plugin registry,
 * auth, and router. Nav items are built from registered plugin RouteManifests.
 * Adding a plugin automatically adds its nav entries.
 */
export const Sidebar: React.FC = () => {
  const [navItems, setNavItems] = useState<NavItem[]>(() =>
    buildNavItems(pluginRegistry.getAllPlugins()),
  );
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  useEffect(
    () =>
      pluginRegistry.onChange(() => {
        setNavItems(buildNavItems(pluginRegistry.getAllPlugins()));
      }),
    [],
  );

  const sidebarUser: SidebarUser = {
    name: user?.name,
    email: user?.email,
  };

  return (
    <UiSidebar
      nav={navItems.map((item) => (
        <SidebarNavItem key={item.path} to={item.path} label={item.label} icon={item.icon} />
      ))}
      user={sidebarUser}
      onSignOut={() => void logout()}
      onProfileClick={() => navigate(ROUTE_PATHS.PROFILE)}
      storageKey="canvas-sidebar-collapsed"
    />
  );
};
