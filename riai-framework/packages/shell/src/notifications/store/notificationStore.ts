import { create } from 'zustand';
import type { NotificationConfig } from '../config/NotificationConfig';
import type {
  RiaiNotification,
  RiaiNotificationPriority,
  RiaiNotificationSortOption,
  RiaiNotificationStatus,
  RiaiNotificationType,
} from '../types/riai-notifications';
import { NOTIFICATIONS_PAGE_SIZE } from '../types/riai-notifications';
import {
  fetchNotifications,
  fetchNotificationProjectOptions,
  fetchUnreadCount,
  hideNotification as apiHideNotification,
  markAllNotificationsRead as apiMarkAllRead,
  markNotificationRead as apiMarkRead,
  markNotificationUnread as apiMarkUnread,
} from '../api/notifications-api';
import type { NotificationToast } from '../utils/inviteResponse';

const NOTIFICATIONS_MAX_PAGE_SIZE = 100;

export interface RiaiNotificationFiltersState {
  projectIds: string[];
  types: RiaiNotificationType[];
  priorities: RiaiNotificationPriority[];
  status: RiaiNotificationStatus | undefined;
  search: string;
}

const DEFAULT_FILTERS: RiaiNotificationFiltersState = {
  projectIds: [],
  types: [],
  priorities: [],
  status: undefined,
  search: '',
};

export interface RiaiNotificationStore {
  config: NotificationConfig | null;
  isOpen: boolean;
  /** When true, expanded view occupies the main content area. */
  isExpanded: boolean;
  unreadCount: number;
  notifications: RiaiNotification[];
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  nextPage?: number;
  nextCursor: string | null;
  filters: RiaiNotificationFiltersState;
  sortBy: RiaiNotificationSortOption;
  projectOptions: { id: string; name: string }[];
  inviteResponseToast: NotificationToast | null;
  /** IDs for which a collab invite response succeeded — used to hide buttons without a round-trip. */
  respondedInviteIds: Set<string>;

  setConfig: (config: NotificationConfig) => void;
  openPanel: () => void;
  closePanel: () => void;
  togglePanel: () => void;
  setExpanded: (expanded: boolean) => void;
  setFilters: (patch: Partial<RiaiNotificationFiltersState>) => void;
  setSortBy: (sort: RiaiNotificationSortOption) => void;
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

export const useRiaiNotificationStore = create<RiaiNotificationStore>((set, get) => ({
  config: null,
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
  inviteResponseToast: null,
  respondedInviteIds: new Set<string>(),

  setConfig: (config) => set({ config }),

  openPanel: () => set({ isOpen: true }),
  closePanel: () => set({ isOpen: false, isExpanded: false }),
  togglePanel: () => set((s) => ({ isOpen: !s.isOpen })),
  setExpanded: (expanded) => set({ isExpanded: expanded }),

  setFilters: (patch) => {
    set((s) => ({ filters: { ...s.filters, ...patch }, nextPage: 1, nextCursor: null }));
  },

  setSortBy: (sort) => set({ sortBy: sort, nextPage: 1, nextCursor: null }),

  setInviteResponseToast: (toast) => set({ inviteResponseToast: toast }),

  markInviteResponded: (notificationId) => {
    set((s) => {
      const next = new Set(s.respondedInviteIds);
      next.add(notificationId);
      return { respondedInviteIds: next };
    });
  },

  markAsRead: (id) => {
    const { config } = get();
    if (!config) return;
    apiMarkRead(id, config).catch((err) => {
      console.warn(`Failed to mark notification ${id} as read on server:`, err);
      set((s) => {
        const item = s.notifications.find((n) => n.id === id);
        if (item?.status === 'read') {
          return {
            notifications: s.notifications.map((n) =>
              n.id === id ? { ...n, status: 'unread' as const } : n,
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
          n.id === id ? { ...n, status: 'read' as const } : n,
        ),
        unreadCount: wasUnread ? Math.max(0, s.unreadCount - 1) : s.unreadCount,
      };
    });
  },

  markAsUnread: (id) => {
    const { config } = get();
    if (!config) return;
    apiMarkUnread(id, config).catch((err) => {
      console.warn(`Failed to mark notification ${id} as unread on server:`, err);
      set((s) => {
        const item = s.notifications.find((n) => n.id === id);
        if (item?.status === 'unread') {
          return {
            notifications: s.notifications.map((n) =>
              n.id === id ? { ...n, status: 'read' as const } : n,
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
          n.id === id ? { ...n, status: 'unread' as const } : n,
        ),
        unreadCount: wasRead ? s.unreadCount + 1 : s.unreadCount,
      };
    });
  },

  markAllAsRead: async () => {
    const { config } = get();
    if (!config) return;
    await apiMarkAllRead(config);
    set((s) => ({
      notifications: s.notifications.map((n) => ({ ...n, status: 'read' as const })),
      unreadCount: 0,
    }));
  },

  hideNotification: async (id) => {
    const { config } = get();
    if (!config) return;
    await apiHideNotification(id, config);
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
    return get().hideNotification(id);
  },

  loadMore: () => {
    const { loadingMore, hasMore, loadNotifications } = get();
    if (!loadingMore && hasMore) loadNotifications(true);
  },

  loadNotifications: async (append, pageSize) => {
    const state = get();
    const { config, filters, sortBy, nextPage, nextCursor, isExpanded } = state;

    if (!config) {
      console.warn('Cannot load notifications: NotificationConfig not set');
      return;
    }

    if (append) {
      set({ loadingMore: true });
    } else {
      set({ loading: true, nextPage: 1, nextCursor: null });
    }

    const pageToFetch = append ? (nextPage ?? 1) : 1;
    const cursor = append ? (nextCursor ?? undefined) : undefined;
    const requestedPageSize = pageSize ?? (isExpanded ? NOTIFICATIONS_MAX_PAGE_SIZE : NOTIFICATIONS_PAGE_SIZE);
    const effectivePageSize = Math.min(requestedPageSize, NOTIFICATIONS_MAX_PAGE_SIZE);

    try {
      const res = await fetchNotifications(
        {
          search: filters.search || undefined,
          projectIds: filters.projectIds.length ? filters.projectIds : undefined,
          types: filters.types.length ? filters.types : undefined,
          priorities: filters.priorities.length ? filters.priorities : undefined,
          status: filters.status,
          sortBy,
          pageSize: effectivePageSize,
          page: pageToFetch,
          cursor,
        },
        config,
      );

      const shouldRefreshProjectOptions = !append && state.projectOptions.length === 0;
      const projectOptions = shouldRefreshProjectOptions
        ? await fetchNotificationProjectOptions(config)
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
        set({ notifications: res.items, hasMore, nextPage: res.nextPage, nextCursor: res.nextCursor ?? null, projectOptions });
      }
    } catch (error) {
      console.error('Failed to load notifications', error);
    } finally {
      set({ loading: false, loadingMore: false });
    }
  },

  refreshUnreadCount: async () => {
    const { config } = get();
    if (!config) return;
    const count = await fetchUnreadCount(config);
    set({ unreadCount: count });
  },
}));
