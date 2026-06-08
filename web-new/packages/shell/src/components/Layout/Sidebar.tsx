import React, { useState, useEffect } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { pluginRegistry } from '../../services/PluginRegistry';
import { ROUTE_PATHS } from '../../router/paths';
import type { LoadedPlugin } from '@canvas/contracts';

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
 * Sidebar navigation — built dynamically from registered plugin RouteManifests.
 * No hardcoded routes. Adding a new plugin automatically adds its nav items.
 */
export const Sidebar: React.FC = () => {
  const navigate = useNavigate();
  const [navItems, setNavItems] = useState<NavItem[]>(() =>
    buildNavItems(pluginRegistry.getAllPlugins()),
  );

  // Re-render when plugins are registered/unregistered
  useEffect(() => pluginRegistry.onChange(() => {
    setNavItems(buildNavItems(pluginRegistry.getAllPlugins()));
  }), []);

  return (
    <aside
      style={{
        width: 220,
        borderRight: '1px solid var(--riai-divider)',
        background: 'var(--riai-surface-variant)',
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0,
        overflowY: 'auto',
      }}
    >
      <div
        onClick={() => navigate('/')}
        style={{
          padding: '20px 16px 12px',
          fontWeight: 700,
          fontSize: 15,
          color: 'var(--riai-text-primary)',
          borderBottom: '1px solid var(--riai-divider)',
          cursor: 'pointer',
          userSelect: 'none',
        }}
      >
        🚀 Canvas
      </div>

      <nav style={{ padding: '8px 0' }}>
        {navItems.length === 0 ? (
          <p
            style={{
              padding: '12px 16px',
              fontSize: 13,
              color: 'var(--riai-text-secondary)',
              margin: 0,
            }}
          >
            No plugins loaded
          </p>
        ) : (
          navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              style={({ isActive }) => ({
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 16px',
                textDecoration: 'none',
                fontSize: 14,
                color: isActive
                  ? 'var(--riai-primary)'
                  : 'var(--riai-text-primary)',
                background: isActive ? 'var(--riai-primary-faint)' : 'transparent',
                fontWeight: isActive ? 600 : 400,
                borderLeft: isActive
                  ? '3px solid var(--riai-primary)'
                  : '3px solid transparent',
              })}
            >
              {item.icon && <span aria-hidden="true">{item.icon}</span>}
              {item.label}
            </NavLink>
          ))
        )}
      </nav>

      {/* Shell-native links — always present regardless of loaded plugins */}
      <div
        style={{
          marginTop: 'auto',
          borderTop: '1px solid var(--riai-divider)',
          padding: '8px 0',
        }}
      >
        <NavLink
          to={ROUTE_PATHS.PROFILE}
          style={({ isActive }) => ({
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 16px',
            textDecoration: 'none',
            fontSize: 14,
            color: isActive ? 'var(--riai-primary)' : 'var(--riai-text-primary)',
            background: isActive ? 'var(--riai-primary-faint)' : 'transparent',
            fontWeight: isActive ? 600 : 400,
            borderLeft: isActive ? '3px solid var(--riai-primary)' : '3px solid transparent',
          })}
        >
          <span aria-hidden="true">👤</span>
          Profile
        </NavLink>
      </div>
    </aside>
  );
};
