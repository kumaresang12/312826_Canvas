import { useNotificationContext } from '../context/NotificationProvider';

/**
 * Headless hook for notification panel open/close state.
 * Drives the bell badge and the panel visibility toggle.
 *
 * Requires a <NotificationProvider adapter={...}> ancestor.
 */
export function useNotificationPanel() {
  const adapter = useNotificationContext();
  return {
    isOpen: adapter.isOpen,
    unreadCount: adapter.unreadCount,
    toggle: adapter.toggle,
    open: adapter.open,
    close: adapter.close,
  } as const;
}
