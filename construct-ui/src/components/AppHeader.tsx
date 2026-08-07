import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  HeaderBar,
  NotificationBell,
  SupportIcon,
  ThemeToggleButton,
  useTheme,
} from '@riai/canvas-ui';
import { HeaderBrand, useBranding } from '@riai/canvas-shell';
import { useNotificationStore } from '@/stores/notificationStore';
import { TenantWorkspaceMenu } from './TenantWorkspaceMenu';

/**
 * RIAI product header — shell HeaderBar slots with product actions:
 * Support (branding), TenantWorkspaceMenu (CP workspaces), theme, notifications.
 * Uses @riai/canvas-ui primitives; no Framework fork required.
 */
export const AppHeader: React.FC = () => {
  const { mode, setMode } = useTheme();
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
          <ThemeToggleButton
            mode={mode}
            onToggle={() => setMode(mode === 'dark' ? 'light' : 'dark')}
          />
          <NotificationBell
            unreadCount={unreadCount}
            onClick={togglePanel}
            disabled={false}
          />
        </>
      }
    />
  );
};
