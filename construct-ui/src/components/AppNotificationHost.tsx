import React from 'react';
import { NotificationCenter } from '@/components/NotificationCenter';
import { useNotificationStore } from '@/stores/notificationStore';

const NOTIFICATION_EXPANDED_ROOT_ID = 'notification-expanded-root';

/**
 * Shell-level notification host.
 *
 * Framework Header bell is inert; AppHeader wires it to `notificationStore`.
 * This mounts NotificationCenter once for all shell routes (home, marketplace,
 * playground, …) and provides the expanded-view portal target.
 *
 * Expanded view sits below the shell header so chrome (logo / bell) stays visible.
 */
export const AppNotificationHost: React.FC = () => {
  const isExpanded = useNotificationStore((s) => s.isExpanded);

  return (
    <>
      <NotificationCenter />
      <div
        id={NOTIFICATION_EXPANDED_ROOT_ID}
        className="app-shell__notification-expanded"
        style={{
          display: isExpanded ? 'flex' : 'none',
          position: 'fixed',
          top: 'var(--size-header-height, 56px)',
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 40,
          minHeight: 0,
          flexDirection: 'column',
          overflow: 'hidden',
          paddingLeft: 32,
          paddingRight: 32,
          paddingBottom: 16,
          boxSizing: 'border-box',
        }}
        aria-hidden={!isExpanded}
      />
    </>
  );
};
