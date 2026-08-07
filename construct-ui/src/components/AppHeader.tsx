import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  HeaderBar,
  NotificationBell,
  SupportIcon,
} from '@riai/canvas-ui';
import { HeaderBrand, useBranding } from '@riai/canvas-shell';
import { useNotificationStore } from '@/stores/notificationStore';
import { TenantWorkspaceMenu } from './TenantWorkspaceMenu';
// TEMPORARY (design alignment): remove HeaderThemeToggle + app-header-tokens.css
// once Framework HeaderBar / ThemeToggleButton / badge styles match design and
// AppHeader can use stock @riai/canvas-ui chrome again.
import { HeaderThemeToggle } from './HeaderThemeToggle';
import './app-header-tokens.css';

/**
 * RIAI product header — shell HeaderBar slots with product actions:
 * Support (branding), TenantWorkspaceMenu (CP workspaces), theme, notifications.
 *
 * TEMPORARY: local chrome overrides (`app-header-tokens.css`) and
 * `HeaderThemeToggle` exist only to align with design. Remove them when
 * AppHeader / @riai/canvas-ui header chrome is handled properly in Framework.
 */
export const AppHeader: React.FC = () => {
  const { support } = useBranding();
  const unreadCount = useNotificationStore((s) => s.unreadCount);
  const togglePanel = useNotificationStore((s) => s.togglePanel);
  const refreshUnreadCount = useNotificationStore((s) => s.refreshUnreadCount);
  const currentUserId = useNotificationStore((s) => s.currentUser?.id);

  useEffect(() => {
    if (!currentUserId) return;
    void refreshUnreadCount();
  }, [currentUserId, refreshUnreadCount]);

  const supportLabel = support?.label ?? 'Support';
  // Coerce so a non-numeric store value cannot leave the badge stuck "on".
  // Offline/mock API still returns >0 from MOCK_NOTIFICATIONS (expected).
  const safeUnreadCount =
    typeof unreadCount === 'number' && Number.isFinite(unreadCount)
      ? Math.max(0, unreadCount)
      : 0;

  return (
    <HeaderBar
      left={<HeaderBrand />}
      right={
        <>
          {support &&
            (support.external ? (
              <a
                className="canvas-header-link"
                href={support.href}
                target="_blank"
                rel="noreferrer"
                aria-label={supportLabel}
              >
                <SupportIcon />
                <span>{supportLabel}</span>
              </a>
            ) : (
              <Link
                className="canvas-header-link"
                to={support.href}
                aria-label={supportLabel}
              >
                <SupportIcon />
                <span>{supportLabel}</span>
              </Link>
            ))}
          <TenantWorkspaceMenu />
          <HeaderThemeToggle />
          <NotificationBell
            unreadCount={safeUnreadCount}
            onClick={togglePanel}
            disabled={false}
          />
        </>
      }
    />
  );
};
