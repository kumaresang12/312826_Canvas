import React, { createContext, useContext, type ReactNode } from 'react';
import type { NotificationConfig } from '../config/NotificationConfig';

const NotificationConfigContext = createContext<NotificationConfig | null>(null);

export interface NotificationConfigProviderProps {
  config: NotificationConfig;
  children: ReactNode;
}

/**
 * Makes NotificationConfig available to all notification hooks and components.
 * Mount once above <CanvasProvider> in App.tsx.
 */
export const NotificationConfigProvider: React.FC<NotificationConfigProviderProps> = ({
  config,
  children,
}) => (
  <NotificationConfigContext.Provider value={config}>
    {children}
  </NotificationConfigContext.Provider>
);

/**
 * Returns the current NotificationConfig. Throws if called outside a
 * <NotificationConfigProvider>.
 */
export function useNotificationConfig(): NotificationConfig {
  const config = useContext(NotificationConfigContext);
  if (!config) {
    throw new Error(
      'useNotificationConfig must be used inside <NotificationConfigProvider>. ' +
      'Mount it in App.tsx above <CanvasProvider>.',
    );
  }
  return config;
}
