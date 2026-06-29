import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft } from "@untitledui/icons";
import { cx } from "../../utils/cx";
import { img } from "../../assets";
import { componentOverrideRegistry } from "../../overrides/services/ComponentOverrideRegistry";

export interface SidebarUser {
  name?: string;
  email?: string;
  avatarSrc?: string;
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
  className?: string;
}

const DEFAULT_STORAGE_KEY = "canvas-sidebar-collapsed";

/**
 * Presentational sidebar — collapse/expand, nav slot, scrollable children, user footer.
 *
 * Built with Untitled UI tokens + Tailwind. The shell wires this to the plugin
 * registry, auth, and router. Overrideable via componentOverrideRegistry('Sidebar').
 *
 * @example
 * ```tsx
 * <Sidebar
 *   nav={<SidebarNavItem to="/home" label="Home" icon="home" />}
 *   user={{ name: 'Jane', email: 'jane@example.com' }}
 *   onSignOut={() => logout()}
 * />
 * ```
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
    className,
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

  return (
    <aside
      data-collapsed={collapsed}
      data-has-scroll={!!children}
      className={cx(
        // Base layout + group for child nav items to detect collapsed state
        "group/sidebar flex h-[98%] flex-col self-start overflow-hidden font-sans",
        "border-y border-r border-border-secondary bg-bg-primary",
        "rounded-r-xl transition-[width] duration-300 ease-out",
        // Width: expanded 248px / collapsed 74px
        collapsed ? "w-[74px]" : "w-[248px]",
        className,
      )}
    >
      {/* Nav slot — fixed at top */}
      {nav && (
        <nav
          aria-label="Main navigation"
          className={cx(
            "flex flex-col gap-1 overflow-x-hidden p-2",
            // When no scroll section, let nav fill remaining height
            !children && "min-h-0 flex-1 overflow-y-auto",
          )}
        >
          {nav}
        </nav>
      )}

      {/* Scrollable middle section (projects, chats, etc.) */}
      {children && (
        <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-3">
          {children}
        </div>
      )}

      {/* Footer: user profile + collapse toggle */}
      <div
        className={cx(
          "mt-auto flex items-center gap-1 p-2",
          collapsed && "flex-col items-stretch",
        )}
      >
        {hasUser && (
          <div ref={userRef} className="relative min-w-0 flex-1">
            {/* User dropdown menu */}
            {userMenuOpen && (
              <div
                role="menu"
                className={cx(
                  "absolute bottom-full left-2 right-2 z-50 mb-1",
                  "flex flex-col rounded-lg border border-border-secondary",
                  "bg-bg-primary p-1 shadow-lg",
                )}
              >
                {onProfileClick && (
                  <button
                    type="button"
                    role="menuitem"
                    className={cx(
                      "flex items-center gap-2 rounded-md px-3 py-2",
                      "text-sm text-text-secondary hover:bg-bg-secondary hover:text-text-primary",
                    )}
                    onClick={() => {
                      setUserMenuOpen(false);
                      onProfileClick();
                    }}
                  >
                    <span aria-hidden="true">👤</span>
                    Profile
                  </button>
                )}
                {onSignOut && (
                  <button
                    type="button"
                    role="menuitem"
                    className={cx(
                      "flex items-center gap-2 rounded-md px-3 py-2",
                      "text-sm text-text-secondary hover:bg-bg-secondary hover:text-text-primary",
                    )}
                    onClick={() => {
                      setUserMenuOpen(false);
                      onSignOut();
                    }}
                  >
                    <span aria-hidden="true">↩</span>
                    Sign out
                  </button>
                )}
              </div>
            )}

            {/* User button */}
            <button
              type="button"
              className={cx(
                "flex w-full items-center gap-2 rounded-lg border-none bg-transparent p-1",
                "text-left text-text-primary transition-colors hover:bg-bg-secondary",
                collapsed && "justify-center",
              )}
              onClick={() => setUserMenuOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={userMenuOpen}
              title={displayName}
            >
              {/* Avatar with gradient ring + status dot */}
              <span className="relative flex size-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[rgb(183,168,249)] to-[rgb(255,210,212)] p-[1.5px]">
                <img
                  src={user?.avatarSrc || img("user_avatar.svg")}
                  alt={displayName ? `${displayName} avatar` : "User avatar"}
                  className="size-full rounded-full border border-bg-primary object-cover"
                />
                <span
                  className="absolute right-0 top-1.5 size-2 rounded-full border-[1.5px] border-bg-primary bg-fg-success-secondary"
                  aria-hidden="true"
                />
              </span>

              {/* User name + email (hidden when collapsed) */}
              {!collapsed && (
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-xs font-medium leading-4 text-text-primary">
                    {displayName}
                  </span>
                  {user?.email && (
                    <span className="truncate text-[10px] leading-tight text-text-tertiary">
                      {user.email}
                    </span>
                  )}
                </span>
              )}
            </button>
          </div>
        )}

        {/* Collapse toggle */}
        <button
          type="button"
          className={cx(
            "flex size-6 shrink-0 items-center justify-center",
            "rounded-full border-none bg-transparent text-fg-quinary",
            "cursor-pointer transition-colors hover:text-text-primary",
          )}
          onClick={toggleCollapsed}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-pressed={collapsed}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          <ChevronLeft
            size={18}
            className={cx(
              "transition-transform duration-200",
              collapsed && "rotate-180",
            )}
          />
        </button>
      </div>
    </aside>
  );
};
