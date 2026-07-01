import React, { createContext, useContext, type ReactNode } from 'react';
import type { NotificationAdapter } from '@riai/canvas-contracts';

const NotificationContext = createContext<NotificationAdapter | null>(null);

export interface NotificationProviderProps {
  adapter: NotificationAdapter;
  children: ReactNode;
}

/**
 * Provides a NotificationAdapter to the headless hooks (useNotificationPanel,
 * useNotifications, useNotificationActions).
 *
 * For RIAI: mount <NotificationConfigProvider> + <NotificationProvider adapter={useRiaiNotificationAdapter()}>
 * in App.tsx. The adapter is reactive — when unreadCount or isOpen changes in the
 * Zustand store, useRiaiNotificationAdapter() returns a new object, React sees the new
 * context value, and consumers re-render.
 */
export const NotificationProvider: React.FC<NotificationProviderProps> = ({
  adapter,
  children,
}) => (
  <NotificationContext.Provider value={adapter}>
    {children}
  </NotificationContext.Provider>
);

/** Returns the NotificationAdapter from context. Throws if not inside a NotificationProvider. */
export function useNotificationContext(): NotificationAdapter {
  const adapter = useContext(NotificationContext);
  if (!adapter) {
    throw new Error(
      'Notification hooks must be used inside <NotificationProvider>.',
    );
  }
  return adapter;
}
