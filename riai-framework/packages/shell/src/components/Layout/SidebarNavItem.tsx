import React from 'react';
import { NavLink } from 'react-router-dom';
import { resolveIcon } from '@riai/canvas-ui';

export interface SidebarNavItemProps {
  to: string;
  label: string;
  /**
   * Icon: a @riai/canvas-ui icon name (e.g. 'dashboard', 'grid', 'bot') renders the
   * real SVG icon; any other string (e.g. an emoji) renders as-is.
   */
  icon?: string;
  /** Match the route exactly (use for '/' so it isn't active on every route) */
  end?: boolean;
}

/**
 * A single sidebar nav entry — a router NavLink styled with the @riai/canvas-ui
 * sidebar chrome classes. Lives in the shell (not @riai/canvas-ui) because it needs
 * react-router. Active state turns the icon cell into the RIAI gradient circle.
 */
export const SidebarNavItem: React.FC<SidebarNavItemProps> = ({ to, label, icon, end }) => {
  const iconEl = resolveIcon(icon) ?? (icon ? <span>{icon}</span> : null);
  return (
    <NavLink
      to={to}
      end={end}
      title={label}
      className={({ isActive }) =>
        ['canvas-sidebar__item', isActive ? 'canvas-sidebar__item--active' : '']
          .filter(Boolean)
          .join(' ')
      }
    >
      {/* Always render the icon cell so the [icon | label] grid stays aligned. */}
      <span className="canvas-sidebar__icon" aria-hidden="true">
        {iconEl}
      </span>
      <span className="canvas-sidebar__label">{label}</span>
    </NavLink>
  );
};
