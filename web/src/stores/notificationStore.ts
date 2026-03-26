import { create } from 'zustand';

import {
  deleteNotification as apiDeleteNotification,
  fetchNotifications,
  fetchUnreadCount,
  hideNotification as apiHideNotification,
  markAllNotificationsRead as apiMarkAllRead,
  markNotificationRead as apiMarkRead,
  markNotificationUnread as apiMarkUnread,
} from '../api/notifications-api';
import { MOCK_PROJECT_OPTIONS } from '../mocks/notificationFixtures';
import type {
  Notification,
  NotificationPriority,
  NotificationSortOption,
  NotificationStatus,
  NotificationType,
} from '../types/notifications';
import { NOTIFICATIONS_PAGE_SIZE } from '../types/notifications';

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

  openPanel: () => void;
  closePanel: () => void;
  togglePanel: () => void;
  setExpanded: (expanded: boolean) => void;
  setFilters: (patch: Partial<NotificationFiltersState>) => void;
  setSortBy: (sort: NotificationSortOption) => void;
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
  projectOptions: MOCK_PROJECT_OPTIONS,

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

  markAsRead: (id) => {
    apiMarkRead(id); // fire-and-forget; local state updates immediately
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
    apiMarkUnread(id); // fire-and-forget; local state updates immediately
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
    await apiMarkAllRead();
    set((s) => ({
      notifications: s.notifications.map((n) => ({ ...n, status: 'read' as const })),
      unreadCount: 0,
    }));
  },

  hideNotification: async (id) => {
    await apiHideNotification(id);
    set((s) => {
      const item = s.notifications.find((n) => n.id === id);
      const wasUnread = item?.status === 'unread';
      return {
        notifications: s.notifications.filter((n) => n.id !== id),
        unreadCount: wasUnread ? Math.max(0, s.unreadCount - 1) : s.unreadCount,
      };
    });
  },

  deleteNotification: async (id) => {
    await apiDeleteNotification(id);
    set((s) => {
      const item = s.notifications.find((n) => n.id === id);
      const wasUnread = item?.status === 'unread';
      return {
        notifications: s.notifications.filter((n) => n.id !== id),
        unreadCount: wasUnread ? Math.max(0, s.unreadCount - 1) : s.unreadCount,
      };
    });
  },

  loadMore: () => {
    const { loadingMore, hasMore, loadNotifications } = get();
    if (!loadingMore && hasMore) {
      loadNotifications(true);
    }
  },

  loadNotifications: async (append, pageSize) => {
    const state = get();
    const { filters, sortBy, nextPage, nextCursor, isExpanded } = state;
    if (append) {
      set({ loadingMore: true });
    } else {
      set({ loading: true, nextPage: 1, nextCursor: null });
    }
    const pageToFetch = append ? (nextPage ?? 1) : 1;
    const cursor = append ? (nextCursor ?? undefined) : undefined;
    // Use provided pageSize, or if expanded use 1000, otherwise use default 5
    const effectivePageSize = pageSize ?? (isExpanded ? 1000 : NOTIFICATIONS_PAGE_SIZE);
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
      });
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
        });
      }
    } catch (error) {
      console.error('Failed to load notifications', error);
    } finally {
      set({ loading: false, loadingMore: false });
    }
  },

  refreshUnreadCount: async () => {
    const count = await fetchUnreadCount();
    set({ unreadCount: count });
  },
}));
