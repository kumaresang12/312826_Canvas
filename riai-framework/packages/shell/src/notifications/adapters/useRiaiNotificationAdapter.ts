import { useEffect, useMemo } from 'react';
import type { NotificationAdapter, NotificationPage } from '@riai/canvas-contracts';
import { useNotificationConfig } from '../context/NotificationConfigContext';
import { useRiaiNotificationStore } from '../store/notificationStore';

/**
 * Bridges the RIAI Zustand notification store to the generic NotificationAdapter
 * interface used by @riai/canvas-shell's BrandingContext / HeaderActions.
 *
 * Mount this hook in App.tsx (or wherever CanvasProvider is configured) and pass
 * the returned adapter to `branding.notifications`. The hook subscribes to the
 * Zustand store so that badge count and open state update reactively.
 *
 * Requires a <NotificationConfigProvider> ancestor.
 */
export function useRiaiNotificationAdapter(): NotificationAdapter {
  const config = useNotificationConfig();

  // Wire config into the store whenever it changes so API calls can use the auth token.
  // Also seed the unread badge immediately — important in mock/offline mode where the
  // WebSocket backfill is skipped (so the badge would otherwise start at 0 until the
  // panel is opened for the first time).
  useEffect(() => {
    const store = useRiaiNotificationStore.getState();
    store.setConfig(config);
    void store.refreshUnreadCount();
  }, [config]);

  // Subscribe to reactive state — causes App.tsx (and thus BrandingContext) to re-render
  // when unreadCount or isOpen change, propagating updates to HeaderActions.
  const isOpen = useRiaiNotificationStore((s) => s.isOpen);
  const unreadCount = useRiaiNotificationStore((s) => s.unreadCount);

  return useMemo(
    (): NotificationAdapter => ({
      isOpen,
      unreadCount,

      toggle: () => useRiaiNotificationStore.getState().togglePanel(),
      open: () => useRiaiNotificationStore.getState().openPanel(),
      close: () => useRiaiNotificationStore.getState().closePanel(),

      loadNotifications: async (): Promise<NotificationPage> => {
        await useRiaiNotificationStore.getState().loadNotifications(false);
        const state = useRiaiNotificationStore.getState();
        return {
          items: state.notifications.map((n) => ({
            id: n.id,
            title: n.title,
            description: n.description || undefined,
            createdAt: String(n.createdAt),
            status: n.status,
            priority: (n.priority?.toLowerCase() as 'high' | 'medium' | 'low') ?? undefined,
            iconKey: n.icon,
          })),
          hasMore: state.hasMore,
          nextCursor: state.nextCursor ?? undefined,
        };
      },

      loadMore: async () => {
        await useRiaiNotificationStore.getState().loadNotifications(true);
      },

      markRead: async (id: string) => {
        useRiaiNotificationStore.getState().markAsRead(id);
      },

      markUnread: async (id: string) => {
        useRiaiNotificationStore.getState().markAsUnread(id);
      },

      markAllRead: async () => {
        await useRiaiNotificationStore.getState().markAllAsRead();
      },

      hide: async (id: string) => {
        await useRiaiNotificationStore.getState().hideNotification(id);
      },
    }),
    [isOpen, unreadCount],
  );
}
