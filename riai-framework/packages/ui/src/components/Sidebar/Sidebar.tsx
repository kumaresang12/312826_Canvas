import React, { useEffect, useRef, useState } from 'react';
import './styles.css';
import { DoubleChevronLeftIcon } from '../../icons';
import { Avatar } from '../shell-frame/Avatar';
import { componentOverrideRegistry } from '../../overrides/services/ComponentOverrideRegistry';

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

const DEFAULT_STORAGE_KEY = 'canvas-sidebar-collapsed';

export const Sidebar: React.FC<SidebarProps> = (props) => {
  const Override = componentOverrideRegistry.resolve('Sidebar') as React.ComponentType<SidebarProps> | null;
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
      return localStorage.getItem(storageKey) === 'true';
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
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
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

  const displayName = user?.name || user?.email || 'Account';
  const hasUser = !!(user || onSignOut || onProfileClick);

  return (
    <aside
      className={[
        'canvas-sidebar',
        collapsed ? 'canvas-sidebar--collapsed' : '',
        children ? 'canvas-sidebar--has-scroll' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {nav && <div className="canvas-sidebar__nav">{nav}</div>}

      {children && <div className="canvas-sidebar__scroll">{children}</div>}

      <div className="canvas-sidebar__footer">
        {hasUser && (
          <div ref={userRef} style={{ position: 'relative', flex: 1, minWidth: 0 }}>
            {userMenuOpen && (
              <div className="canvas-sidebar__user-menu" role="menu">
                {onProfileClick && (
                  <button
                    type="button"
                    className="canvas-sidebar__user-menu-item"
                    role="menuitem"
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
                    className="canvas-sidebar__user-menu-item"
                    role="menuitem"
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
            <button
              type="button"
              className="canvas-sidebar__user"
              onClick={() => setUserMenuOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={userMenuOpen}
              title={displayName}
            >
              <span className="canvas-sidebar__avatar-ring">
                <Avatar src={user?.avatarSrc} name={displayName} size="100%" />
                <span className="canvas-sidebar__status-dot" aria-hidden="true" />
              </span>
              <span className="canvas-sidebar__user-meta">
                <span className="canvas-sidebar__user-name">{displayName}</span>
                {(user?.subtitle || user?.email) && (
                  <span className="canvas-sidebar__user-email">{user?.subtitle ?? user?.email}</span>
                )}
              </span>
            </button>
          </div>
        )}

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
