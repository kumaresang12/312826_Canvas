import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar } from '@canvas/ui';
import { useAuth } from '../../hooks/useAuth';
import { ROUTE_PATHS } from '../../router/paths';

/**
 * Sidebar profile/user section — avatar + name/email with a small menu
 * (Profile, Sign out). Replaces the bare Profile nav link and is the home for
 * Sign out (moved here from the header). Wired to auth + router, so it lives in
 * the shell. Collapses to just the avatar when the sidebar is collapsed.
 *
 * Visual port of web/src/components/UserMenu.tsx, simplified to an inline
 * popover (no portal) for now.
 */
export const SidebarUserSection: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Close the menu on outside click
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  const displayName = user?.name || user?.email || 'Account';

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      {open && (
        <div className="canvas-sidebar__user-menu" role="menu">
          <button
            type="button"
            className="canvas-sidebar__user-menu-item"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              navigate(ROUTE_PATHS.PROFILE);
            }}
          >
            <span aria-hidden="true">👤</span>
            Profile
          </button>
          <button
            type="button"
            className="canvas-sidebar__user-menu-item"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              void logout();
            }}
          >
            <span aria-hidden="true">↩</span>
            Sign out
          </button>
        </div>
      )}

      <button
        type="button"
        className="canvas-sidebar__user"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        title={displayName}
      >
        <span className="canvas-sidebar__avatar-ring">
          <Avatar name={displayName} size="100%" />
          <span className="canvas-sidebar__status-dot" aria-hidden="true" />
        </span>
        <span className="canvas-sidebar__user-meta">
          <span className="canvas-sidebar__user-name">{displayName}</span>
          {user?.email && <span className="canvas-sidebar__user-email">{user.email}</span>}
        </span>
      </button>
    </div>
  );
};
