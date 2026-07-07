import React, { useEffect, useRef, useState } from "react";
import "./styles.css";
import { DoubleChevronLeftIcon } from "../../icons";
import { Avatar } from "../../primitives/avatar/avatar";
import { cx } from "../../utils/cx";
import { componentOverrideRegistry } from "../../overrides/services/ComponentOverrideRegistry";

export interface SidebarUser {
  name?: string;
  email?: string;
  avatarSrc?: string;
  /** Second line shown below the display name. Falls back to email when omitted. */
  subtitle?: string;
}

export interface SidebarProps {
  /**
   * Fixed top nav items — e.g. <SidebarNavItem> elements from @riai/canvas-shell.
   * Renders in the upper nav rail, non-scrolling.
   */
  nav?: React.ReactNode;
  /**
   * Scrollable middle content — construct-ui uses this for projects/chats lists.
   * When provided, the nav section stays at natural height and this section
   * fills the remaining space with overflow-y: auto.
   */
  children?: React.ReactNode;
  /** User info for the footer profile section. */
  user?: SidebarUser;
  onSignOut?: () => void;
  onProfileClick?: () => void;
  /**
   * localStorage key for collapse state persistence.
   * Override per-app so shell and construct-ui don't share the same key.
   */
  storageKey?: string;
}

const DEFAULT_STORAGE_KEY = "canvas-sidebar-collapsed";

/**
 * Sidebar shell component — the outer chrome for the navigation rail.
 *
 * Aligned with Untitled UI design system:
 * - 248px expanded / 74px collapsed width
 * - 12px border radius on right corners
 * - Semantic tokens for colors
 * - 40px avatar with online status in footer
 */
export const Sidebar: React.FC<SidebarProps> = (props) => {
  const Override = componentOverrideRegistry.resolve(
    "Sidebar",
  ) as React.ComponentType<SidebarProps> | null;
  if (Override) return <Override {...props} />;

  const {
    nav,
    children,
    user,
    onSignOut,
    onProfileClick,
    storageKey = DEFAULT_STORAGE_KEY,
  } = props;

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(storageKey) === "true";
    } catch {
      return false;
    }
  });
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!userMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (userRef.current && !userRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [userMenuOpen]);

  const toggleCollapsed = () =>
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(storageKey, String(next));
      } catch {
        // storage unavailable — silently continue
      }
      return next;
    });

  const displayName = user?.name || user?.email || "Account";
  const hasUser = !!(user || onSignOut || onProfileClick);

  // Derive initials from display name for avatar fallback
  const initials = displayName
    .split(" ")
    .map((n) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <aside
      className={cx(
        // Keep BEM root class for nav item styling compatibility
        "canvas-sidebar",
        // Base layout
        "flex flex-col flex-shrink-0 self-start h-[98%] overflow-hidden",
        // Background + border — semantic tokens
        "bg-[var(--color-bg-primary)]",
        "border-t border-r border-b border-[var(--color-border-secondary)]",
        // Shape — rounded right corners (12px = xl)
        "rounded-r-xl",
        // Typography
        "font-sans text-[var(--color-text-secondary)]",
        // Width transition
        "transition-[width] duration-[400ms] ease-[cubic-bezier(0.22,1,0.36,1)]",
        // Shadow per Figma
        "shadow-xs",
        // Width based on collapsed state
        collapsed ? "w-[74px]" : "w-[248px]",
        // State classes for children
        collapsed && "canvas-sidebar--collapsed",
        children && "canvas-sidebar--has-scroll",
      )}
    >
      {/* Nav slot — fixed top, non-scrolling */}
      {nav && (
        <div className="canvas-sidebar__nav flex flex-col gap-2 px-3 pt-4 overflow-x-hidden">
          {nav}
        </div>
      )}

      {/* Scrollable children slot — projects/chats/sections */}
      {children && (
        <div
          className={cx(
            "canvas-sidebar__scroll",
            "flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4",
            collapsed && "hidden",
          )}
        >
          {children}
        </div>
      )}

      {/* Footer — user profile + collapse toggle */}
      <div
        className={cx(
          "canvas-sidebar__footer",
          "mt-auto flex items-center gap-1 px-4 pb-4 pt-5",
          collapsed ? "flex-col items-stretch" : "flex-row-reverse",
        )}
      >
        {/* Collapse toggle */}
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-pressed={collapsed}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className={cx(
            "canvas-sidebar__collapse-toggle",
            "flex-shrink-0 w-6 h-6 flex items-center justify-center",
            "border-none bg-transparent rounded-full cursor-pointer",
            "text-[var(--color-fg-tertiary)]",
            "hover:text-[var(--color-text-primary)]",
            "transition-colors duration-150",
          )}
        >
          <DoubleChevronLeftIcon
            size={18}
            className={cx(
              "canvas-sidebar__collapse-icon",
              "transition-transform duration-150",
              collapsed && "rotate-180",
            )}
          />
        </button>

        {hasUser && (
          <div ref={userRef} className="relative flex-1 min-w-0">
            {/* User dropdown menu */}
            {userMenuOpen && (
              <div
                role="menu"
                className={cx(
                  "absolute bottom-full left-2 right-2 mb-1",
                  "flex flex-col p-1",
                  "bg-[var(--color-bg-primary)] border border-[var(--color-border-secondary)]",
                  "rounded-md shadow-lg z-50",
                )}
              >
                {onProfileClick && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                      onProfileClick();
                    }}
                    className={cx(
                      "flex items-center gap-2 px-3 py-2 w-full text-left",
                      "text-sm text-[var(--color-text-primary)]",
                      "rounded-sm cursor-pointer border-none bg-transparent",
                      "hover:bg-[var(--color-bg-secondary)]",
                      "transition-colors duration-150",
                    )}
                  >
                    <span aria-hidden="true">👤</span>
                    Profile
                  </button>
                )}
                {onSignOut && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                      onSignOut();
                    }}
                    className={cx(
                      "flex items-center gap-2 px-3 py-2 w-full text-left",
                      "text-sm text-[var(--color-text-primary)]",
                      "rounded-sm cursor-pointer border-none bg-transparent",
                      "hover:bg-[var(--color-bg-secondary)]",
                      "transition-colors duration-150",
                    )}
                  >
                    <span aria-hidden="true">↩</span>
                    Sign out
                  </button>
                )}
              </div>
            )}

            {/* User button with avatar */}
            <button
              type="button"
              onClick={() => setUserMenuOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={userMenuOpen}
              title={displayName}
              className={cx(
                "canvas-sidebar__user",
                "relative flex items-center gap-2 w-full py-1",
                "border-none bg-transparent rounded-md cursor-pointer text-left",
                "text-[var(--color-text-primary)]",
                "hover:bg-[var(--color-bg-secondary)]",
                "transition-colors duration-150",
                collapsed && "justify-center",
              )}
            >
              {/* Avatar with online status — using Untitled UI Avatar primitive */}
              <Avatar
                size="md"
                src={user?.avatarSrc}
                alt={displayName}
                initials={initials}
                status="online"
                border
                className="flex-shrink-0"
              />

              {/* User meta — hidden when collapsed */}
              {!collapsed && (
                <div className="flex flex-col min-w-0">
                  <span className="text-sm font-semibold leading-5 text-[var(--color-text-primary)] truncate">
                    {displayName}
                  </span>
                  {(user?.subtitle || user?.email) && (
                    <span className="text-sm font-normal leading-5 text-[var(--color-text-tertiary)] truncate">
                      {user?.subtitle ?? user?.email}
                    </span>
                  )}
                </div>
              )}
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};
