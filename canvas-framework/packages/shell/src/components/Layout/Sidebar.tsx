import React, { useEffect, useState } from 'react';
import { DoubleChevronLeftIcon } from '@canvas/ui';
import { pluginRegistry } from '../../services/PluginRegistry';
import type { LoadedPlugin } from '@canvas/contracts';
import { SidebarNavItem } from './SidebarNavItem';
import { SidebarUserSection } from './SidebarUserSection';

interface NavItem {
  path: string;
  label: string;
  icon?: string;
}

const COLLAPSED_STORAGE_KEY = 'canvas-sidebar-collapsed';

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
 * Sidebar navigation — RIAI-styled chrome that sits BELOW the full-width header
 * (the logo lives in the header, not here). The nav is built entirely from
 * registered plugin RouteManifests (no hardcoded app routes); adding a plugin
 * automatically adds its nav items.
 *
 * Componentised for an undecided UX: the visual language lives in @canvas/ui
 * sidebar CSS classes, each entry is a reusable <SidebarNavItem>, the user
 * section is <SidebarUserSection>, and the whole sidebar can be swapped via
 * <Layout sidebar={...}/>. Collapse state persists to localStorage and the
 * collapse toggle sits at the bottom by the user (matching the RIAI web shell).
 */
export const Sidebar: React.FC = () => {
  const [navItems, setNavItems] = useState<NavItem[]>(() =>
    buildNavItems(pluginRegistry.getAllPlugins()),
  );
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(COLLAPSED_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  // Re-render when plugins are registered/unregistered
  useEffect(
    () =>
      pluginRegistry.onChange(() => {
        setNavItems(buildNavItems(pluginRegistry.getAllPlugins()));
      }),
    [],
  );

  const toggleCollapsed = () =>
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(COLLAPSED_STORAGE_KEY, String(next));
      } catch {
        // storage unavailable — silently continue
      }
      return next;
    });

  return (
    <aside
      className={['canvas-sidebar', collapsed ? 'canvas-sidebar--collapsed' : '']
        .filter(Boolean)
        .join(' ')}
    >
      <nav className="canvas-sidebar__nav">
        {navItems.length === 0 ? (
          <p className="canvas-sidebar__empty">No plugins loaded</p>
        ) : (
          navItems.map((item) => (
            <SidebarNavItem key={item.path} to={item.path} label={item.label} icon={item.icon} />
          ))
        )}
      </nav>

      {/* Profile/user section + collapse toggle — always present (RIAI: bottom-left) */}
      <div className="canvas-sidebar__footer">
        <SidebarUserSection />
        <button
          type="button"
          className="canvas-sidebar__collapse-toggle"
          onClick={toggleCollapsed}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-pressed={collapsed}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <DoubleChevronLeftIcon size={18} className="canvas-sidebar__collapse-icon" />
        </button>
      </div>
    </aside>
  );
};
