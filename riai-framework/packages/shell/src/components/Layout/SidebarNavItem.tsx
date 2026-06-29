import React from "react";
import { NavLink } from "react-router-dom";
import { resolveIcon, cx } from "@riai/canvas-ui";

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
 * A single sidebar nav entry — a router NavLink styled with Tailwind + UUI tokens.
 * Lives in the shell (not @riai/canvas-ui) because it needs react-router.
 * Active state turns the icon cell into the RIAI brand gradient circle.
 *
 * Uses the group/sidebar from parent Sidebar to detect collapsed state.
 */
export const SidebarNavItem: React.FC<SidebarNavItemProps> = ({
  to,
  label,
  icon,
  end,
}) => {
  const iconEl = resolveIcon(icon) ?? (icon ? <span>{icon}</span> : null);
  return (
    <NavLink
      to={to}
      end={end}
      title={label}
      className={({ isActive }) =>
        cx(
          // Grid layout: [icon | label]
          "grid min-h-9 items-center gap-2 rounded-md px-3",
          "grid-cols-[35px_minmax(0,1fr)]",
          // Collapsed: icon only, centered
          "group-data-[collapsed=true]/sidebar:grid-cols-[35px] group-data-[collapsed=true]/sidebar:justify-center",
          // Base styles
          "cursor-pointer bg-transparent text-text-secondary no-underline",
          "transition-colors hover:bg-bg-secondary",
          // Active state
          isActive && "font-medium text-text-primary",
        )
      }
    >
      {({ isActive }) => (
        <>
          {/* Icon cell — gradient circle when active */}
          <span
            aria-hidden="true"
            className={cx(
              "flex size-9 shrink-0 items-center justify-center text-[22px] leading-none",
              "text-fg-quinary transition-colors",
              isActive &&
                "rounded-full bg-gradient-to-r from-brand-600 via-brand-400 to-[#e5c990] text-white",
            )}
          >
            {iconEl}
          </span>
          {/* Label — hidden when sidebar collapsed */}
          <span
            className={cx(
              "truncate text-sm text-text-secondary transition-colors",
              "group-data-[collapsed=true]/sidebar:hidden",
              isActive && "font-medium text-text-primary",
            )}
          >
            {label}
          </span>
        </>
      )}
    </NavLink>
  );
};
