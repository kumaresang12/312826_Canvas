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

/**
 * RIAI product header — same shell chrome as `@riai/canvas-shell` Header, but with
 * the notification bell wired to the legacy NotificationCenter store (framework
 * default bell is intentionally inert / disabled).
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
