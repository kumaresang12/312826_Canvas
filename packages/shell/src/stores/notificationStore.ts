import { create } from 'zustand';

import {
  deleteNotification as apiDeleteNotification,
  fetchNotifications,
  fetchNotificationProjectOptions,
  fetchUnreadCount,
  hideNotification as apiHideNotification,
  markAllNotificationsRead as apiMarkAllRead,
  markNotificationRead as apiMarkRead,
  markNotificationUnread as apiMarkUnread,
} from '../api/notifications-api';
import type { User } from '../auth/types';
import type {
  Notification,
  NotificationPriority,
  NotificationSortOption,
  NotificationStatus,
  NotificationType,
} from '../types/notifications';
import { NOTIFICATIONS_PAGE_SIZE } from '../types/notifications';

const NOTIFICATIONS_MAX_PAGE_SIZE = 100;

export interface NotificationFiltersState {
  projectIds: string[];
  types: NotificationType[];
  priorities: NotificationPriority[];
  status: NotificationStatus | undefined;
  search: string;
}

const DEFAULT_FILTERS: NotificationFiltersState = {
  projectIds: [],
  types: [],
  priorities: [],
  status: undefined,
  search: '',
};

export interface NotificationToast {
  title: string;
  message: string;
  variant: 'success' | 'error';
}

export interface NotificationStore {
  isOpen: boolean;
  /** When true, expanded view is shown in main content area (layout hides main, shows expanded slot). */
  isExpanded: boolean;
  unreadCount: number;
  notifications: Notification[];
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  nextPage?: number;
  nextCursor: string | null;
  filters: NotificationFiltersState;
  sortBy: NotificationSortOption;
  projectOptions: { id: string; name: string }[];
  currentUser: User | null;
  inviteResponseToast: NotificationToast | null;
  /** Notification IDs for which a collab invite response (accept/decline) succeeded — used to hide buttons without a backend round-trip. */
  respondedInviteIds: Set<string>;

  openPanel: () => void;
  closePanel: () => void;
  togglePanel: () => void;
  setExpanded: (expanded: boolean) => void;
  setFilters: (patch: Partial<NotificationFiltersState>) => void;
  setSortBy: (sort: NotificationSortOption) => void;
  setCurrentUser: (user: User | null) => void;
  setInviteResponseToast: (toast: NotificationToast | null) => void;
  markInviteResponded: (notificationId: string) => void;
  markAsRead: (id: string) => void;
  markAsUnread: (id: string) => void;
  markAllAsRead: () => Promise<void>;
  hideNotification: (id: string) => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
  loadMore: () => void;
  loadNotifications: (append: boolean, pageSize?: number) => Promise<void>;
  refreshUnreadCount: () => Promise<void>;
}

export const useNotificationStore = create<NotificationStore>((set, get) => ({
  isOpen: false,
  isExpanded: false,
  unreadCount: 0,
  notifications: [],
  loading: false,
  loadingMore: false,
  hasMore: false,
  nextPage: 1,
  nextCursor: null,
  filters: DEFAULT_FILTERS,
  sortBy: 'newest_first',
  projectOptions: [],
  currentUser: null,
  inviteResponseToast: null,
  respondedInviteIds: new Set<string>(),

  openPanel: () => set({ isOpen: true }),
  closePanel: () => set({ isOpen: false, isExpanded: false }),
  togglePanel: () => set((s) => ({ isOpen: !s.isOpen })),
  setExpanded: (expanded) => set({ isExpanded: expanded }),

  setFilters: (patch) => {
    set((s) => ({ filters: { ...s.filters, ...patch }, nextPage: 1, nextCursor: null }));
  },

  setSortBy: (sort) => {
    set({ sortBy: sort, nextPage: 1, nextCursor: null });
  },

  setCurrentUser: (user) => set({ currentUser: user }),

  setInviteResponseToast: (toast) => set({ inviteResponseToast: toast }),

  markInviteResponded: (notificationId) => {
    set((s) => {
      const next = new Set(s.respondedInviteIds);
      next.add(notificationId);
      return { respondedInviteIds: next };
    });
  },

  markAsRead: (id) => {
    const state = get();
    const userId = state.currentUser?.id;
    // Fire-and-forget with error handling; local state updates immediately
    apiMarkRead(id, userId).catch((err) => {
      console.warn(`Failed to mark notification ${id} as read on server:`, err);
      // Revert local state on failure
      set((s) => {
        const item = s.notifications.find((n) => n.id === id);
        if (item?.status === 'read') {
          return {
            notifications: s.notifications.map((n) =>
              n.id === id ? { ...n, status: 'unread' as const } : n
            ),
            unreadCount: s.unreadCount + 1,
          };
        }
        return s;
      });
    });
    set((s) => {
      const item = s.notifications.find((n) => n.id === id);
      const wasUnread = item?.status === 'unread';
      return {
        notifications: s.notifications.map((n) =>
          n.id === id ? { ...n, status: 'read' as const } : n
        ),
        unreadCount: wasUnread ? Math.max(0, s.unreadCount - 1) : s.unreadCount,
      };
    });
  },

  markAsUnread: (id) => {
    const state = get();
    const userId = state.currentUser?.id;
    // Fire-and-forget with error handling; local state updates immediately
    apiMarkUnread(id, userId).catch((err) => {
      console.warn(`Failed to mark notification ${id} as unread on server:`, err);
      // Revert local state on failure
      set((s) => {
        const item = s.notifications.find((n) => n.id === id);
        if (item?.status === 'unread') {
          return {
            notifications: s.notifications.map((n) =>
              n.id === id ? { ...n, status: 'read' as const } : n
            ),
            unreadCount: Math.max(0, s.unreadCount - 1),
          };
        }
        return s;
      });
    });
    set((s) => {
      const item = s.notifications.find((n) => n.id === id);
      const wasRead = item?.status === 'read';
      return {
        notifications: s.notifications.map((n) =>
          n.id === id ? { ...n, status: 'unread' as const } : n
        ),
        unreadCount: wasRead ? s.unreadCount + 1 : s.unreadCount,
      };
    });
  },

  markAllAsRead: async () => {
    const state = get();
    const userId = state.currentUser?.id;
    try {
      await apiMarkAllRead(userId);
      set((s) => ({
        notifications: s.notifications.map((n) => ({ ...n, status: 'read' as const })),
        unreadCount: 0,
      }));
    } catch (error) {
      console.error('Failed to mark all notifications as read:', error);
      throw error;
    }
  },

  hideNotification: async (id) => {
    const state = get();
    const userId = state.currentUser?.id;
    try {
      await apiHideNotification(id, userId);
      set((s) => {
        const item = s.notifications.find((n) => n.id === id);
        const wasUnread = item?.status === 'unread';
        return {
          notifications: s.notifications.filter((n) => n.id !== id),
          unreadCount: wasUnread ? Math.max(0, s.unreadCount - 1) : s.unreadCount,
        };
      });
    } catch (error) {
      console.error(`Failed to hide notification ${id}:`, error);
      throw error;
    }
  },

  deleteNotification: async (id) => {
    const state = get();
    const userId = state.currentUser?.id;
    try {
      await apiDeleteNotification(id, userId);
      set((s) => {
        const item = s.notifications.find((n) => n.id === id);
        const wasUnread = item?.status === 'unread';
        return {
          notifications: s.notifications.filter((n) => n.id !== id),
          unreadCount: wasUnread ? Math.max(0, s.unreadCount - 1) : s.unreadCount,
        };
      });
    } catch (error) {
      console.error(`Failed to delete notification ${id}:`, error);
      throw error;
    }
  },

  loadMore: () => {
    const { loadingMore, hasMore, loadNotifications } = get();
    if (!loadingMore && hasMore) {
      loadNotifications(true);
    }
  },

  loadNotifications: async (append, pageSize) => {
    const state = get();
    const { filters, sortBy, nextPage, nextCursor, isExpanded, currentUser } = state;
    const userId = currentUser?.id;

    if (!userId) {
      console.warn('Cannot load notifications: user not authenticated');
      return;
    }

    if (append) {
      set({ loadingMore: true });
    } else {
      set({ loading: true, nextPage: 1, nextCursor: null });
    }
    const pageToFetch = append ? (nextPage ?? 1) : 1;
    const cursor = append ? (nextCursor ?? undefined) : undefined;
    // Backend validates page_size <= 100, so cap expanded/default requests accordingly.
    const requestedPageSize = pageSize ?? (isExpanded ? NOTIFICATIONS_MAX_PAGE_SIZE : NOTIFICATIONS_PAGE_SIZE);
    const effectivePageSize = Math.min(requestedPageSize, NOTIFICATIONS_MAX_PAGE_SIZE);
    try {
      const res = await fetchNotifications({
        search: filters.search || undefined,
        projectIds: filters.projectIds.length ? filters.projectIds : undefined,
        types: filters.types.length ? filters.types : undefined,
        priorities: filters.priorities.length ? filters.priorities : undefined,
        status: filters.status,
        sortBy,
        pageSize: effectivePageSize,
        page: pageToFetch,
        cursor,
      }, userId);

      const shouldRefreshProjectOptions = !append && state.projectOptions.length === 0;
      const projectOptions = shouldRefreshProjectOptions
        ? await fetchNotificationProjectOptions(userId)
        : state.projectOptions;

      const hasMore = Boolean(res.nextPage ?? res.nextCursor);
      if (append) {
        set((s) => ({
          notifications: [...s.notifications, ...res.items],
          hasMore,
          nextPage: res.nextPage ?? s.nextPage,
          nextCursor: res.nextCursor ?? null,
        }));
      } else {
        set({
          notifications: res.items,
          hasMore,
          nextPage: res.nextPage,
          nextCursor: res.nextCursor ?? null,
          projectOptions,
        });
      }
    } catch (error) {
      console.error('Failed to load notifications', error);
    } finally {
      set({ loading: false, loadingMore: false });
    }
  },

  refreshUnreadCount: async () => {
    const state = get();
    const userId = state.currentUser?.id;
    if (!userId) {
      console.warn('Cannot refresh unread count: user not authenticated');
      return;
    }
    const count = await fetchUnreadCount(userId);
    set({ unreadCount: count });
  },
}));
