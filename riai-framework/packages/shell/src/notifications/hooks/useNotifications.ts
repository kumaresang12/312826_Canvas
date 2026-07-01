import { useState, useEffect, useCallback } from 'react';
import type { ShellNotification } from '@riai/canvas-contracts';
import { useNotificationContext } from '../context/NotificationProvider';

export interface UseNotificationsResult {
  items: ShellNotification[];
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  /** Re-fetch from the first page. */
  reload(): void;
  /** Append the next page. */
  loadMore(): void;
}

/**
 * Headless hook for the notification list. Manages local React state backed by
 * the injected NotificationAdapter.
 *
 * For RIAI: the RiaiNotificationPanel reads from the Zustand store directly for
 * optimistic updates. These hooks are for generic (non-RIAI) consumers.
 *
 * Requires a <NotificationProvider adapter={...}> ancestor.
 */
export function useNotifications(): UseNotificationsResult {
  const adapter = useNotificationContext();
  const [items, setItems] = useState<ShellNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const page = await adapter.loadNotifications();
      setItems(page.items);
      setHasMore(page.hasMore);
    } finally {
      setLoading(false);
    }
  }, [adapter]);

  useEffect(() => {
    reload();
  }, [reload]);

  const loadMore = useCallback(async () => {
    if (!hasMore || loadingMore) return;
    setLoadingMore(true);
    try {
      await adapter.loadMore();
      // Re-fetch full list to get updated items + pagination state.
      const page = await adapter.loadNotifications();
      setItems(page.items);
      setHasMore(page.hasMore);
    } finally {
      setLoadingMore(false);
    }
  }, [adapter, hasMore, loadingMore]);

  return { items, loading, loadingMore, hasMore, reload, loadMore };
}
