import { useCallback } from 'react';
import { useNotificationContext } from '../context/NotificationProvider';

/**
 * Headless hook for notification mutation actions.
 * Wraps adapter methods in stable useCallback references.
 *
 * Requires a <NotificationProvider adapter={...}> ancestor.
 */
export function useNotificationActions() {
  const adapter = useNotificationContext();

  const markRead = useCallback(
    (id: string) => adapter.markRead(id),
    [adapter],
  );

  const markUnread = useCallback(
    (id: string) => adapter.markUnread(id),
    [adapter],
  );

  const markAllRead = useCallback(
    () => adapter.markAllRead(),
    [adapter],
  );

  const hide = useCallback(
    (id: string) => adapter.hide(id),
    [adapter],
  );

  return { markRead, markUnread, markAllRead, hide } as const;
}
