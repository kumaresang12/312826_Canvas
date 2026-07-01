import React, { useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { BrowserRouter } from 'react-router-dom';
import { NotificationEmptyState, NotificationItem, NotificationPanel } from '@riai/canvas-ui';
import { AppRoutes } from './router/routes';
import { DevPanel } from './components/DevPanel/DevPanel';
import { BrandingProvider } from './branding/BrandingContext';
import { useRiaiNotificationAdapter } from './notifications/adapters/useRiaiNotificationAdapter';
import { useRiaiNotificationStore } from './notifications/store/notificationStore';
import { usePluginReady } from './hooks/usePluginReady';

/**
 * Shell demo notification panel — shown when the bell is clicked.
 * Uses the canvas-ui dumb layout primitives connected directly to the
 * RIAI store. Production apps use the full NotificationCenter from
 * web/ (or a future @riai/canvas-shell RiaiNotificationPanel).
 */
const DemoNotificationPanel: React.FC = () => {
  const isOpen = useRiaiNotificationStore((s) => s.isOpen);
  const notifications = useRiaiNotificationStore((s) => s.notifications);
  const loading = useRiaiNotificationStore((s) => s.loading);
  const closePanel = useRiaiNotificationStore((s) => s.closePanel);
  const markAsRead = useRiaiNotificationStore((s) => s.markAsRead);

  // Load notifications when panel opens (mirrors the effect in web NotificationCenter).
  useEffect(() => {
    if (isOpen) {
      void useRiaiNotificationStore.getState().loadNotifications(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return createPortal(
    <>
      {/* backdrop */}
      <div
        onClick={closePanel}
        style={{
          position: 'fixed', inset: 0, zIndex: 999,
        }}
      />
      {/* panel — anchored top-right near the bell */}
      <div
        style={{
          position: 'fixed',
          top: 56,
          right: 16,
          zIndex: 1000,
          width: 400,
        }}
      >
        <NotificationPanel
          mode="compact"
          onClose={closePanel}
          renderHeader={() => (
            <span style={{ fontWeight: 600, fontSize: 14 }}>
              Notifications
            </span>
          )}
          renderList={() =>
            loading ? (
              <div style={{ padding: '24px 16px', textAlign: 'center', color: 'var(--color-text-secondary)', fontSize: 13 }}>
                Loading…
              </div>
            ) : notifications.length === 0 ? (
              <NotificationEmptyState />
            ) : (
              notifications.map((n) => (
                <NotificationItem
                  key={n.id}
                  notification={{
                    id: n.id,
                    title: n.title,
                    description: n.description ?? undefined,
                    createdAt: String(n.createdAt),
                    status: n.status,
                  }}
                  onClick={() => markAsRead(n.id)}
                />
              ))
            )
          }
        />
      </div>
    </>,
    document.body,
  );
};

/** Inner component — needs AuthProvider context (from main.tsx) for useRiaiNotificationAdapter. */
const AppWithNotifications: React.FC = () => {
  const { isPluginReady, pluginError } = usePluginReady();
  const notifAdapter = useRiaiNotificationAdapter();

  const branding = useMemo(
    () => ({
      appName: 'Canvas',
      notifications: notifAdapter,
    }),
    [notifAdapter],
  );

  if (!isPluginReady) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100vh',
          background: 'var(--riai-surface)',
        }}
      >
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 32, marginBottom: 12 }}>🚀</div>
          <p style={{ color: 'var(--riai-text-secondary)', fontSize: 14 }}>
            Loading Canvas...
          </p>
        </div>
      </div>
    );
  }

  if (pluginError) {
    console.warn('[App] Non-blocking plugin error:', pluginError);
  }

  return (
    <BrandingProvider branding={branding}>
      <BrowserRouter>
        <AppRoutes />
        <DemoNotificationPanel />
        {import.meta.env.DEV && <DevPanel />}
      </BrowserRouter>
    </BrandingProvider>
  );
};

const App: React.FC = () => <AppWithNotifications />;

export default App;
