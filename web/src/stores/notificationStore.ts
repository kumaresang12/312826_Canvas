import { create } from 'zustand';

import {
  buildUniqueProjectOptions,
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

function buildListFetchKey(
  filters: NotificationFiltersState,
  sortBy: NotificationSortOption
): string {
  return JSON.stringify({ filters, sortBy });
}

function mergeProjectOptions(
  existing: { id: string; name: string }[],
  items: Notification[]
): { id: string; name: string }[] {
  const merged = new Map(existing.map((option) => [option.name.toLowerCase(), option]));
  for (const option of buildUniqueProjectOptions(items)) {
    merged.set(option.name.toLowerCase(), option);
  }
  return [...merged.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function usesClientSidePagination(filters: NotificationFiltersState): boolean {
  return filters.projectIds.length === 0;
}

function displayPageSize(isExpanded: boolean): number {
  return isExpanded ? NOTIFICATIONS_MAX_PAGE_SIZE : NOTIFICATIONS_PAGE_SIZE;
}

/** Derive the list shown in the UI from fetched data + how many items are visible. */
function syncListView(
  allItems: Notification[],
  visibleCount: number,
  serverHasMore: boolean,
  fallbackNotifications: Notification[] = []
): { notifications: Notification[]; hasMore: boolean } {
  const source = allItems.length > 0 ? allItems : fallbackNotifications;
  const safeVisible = Math.min(Math.max(visibleCount, 0), source.length);
  return {
    notifications: source.slice(0, safeVisible),
    hasMore: safeVisible < source.length || serverHasMore,
  };
}

function updateNotificationInList(
  allItems: Notification[],
  id: string,
  updater: (notification: Notification) => Notification
): Notification[] {
  return allItems.map((notification) =>
    notification.id === id ? updater(notification) : notification
  );
}

export interface NotificationStore {
  isOpen: boolean;
  isExpanded: boolean;
  unreadCount: number;
  /** Full fetched list (source of truth for list data). */
  allItems: Notification[];
  /** How many items from allItems are currently shown in the panel. */
  visibleCount: number;
  /** Slice of allItems shown in the UI — kept in sync via syncListView. */
  notifications: Notification[];
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  nextPage?: number;
  nextCursor: string | null;
  serverNextPage: number;
  serverHasMore: boolean;
  lastListFetchKey: string | null;
  filters: NotificationFiltersState;
  sortBy: NotificationSortOption;
  projectOptions: { id: string; name: string }[];
  projectOptionsFullyLoaded: boolean;
  currentUser: User | null;
  inviteResponseToast: NotificationToast | null;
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
  ensureProjectOptions: () => Promise<void>;
  refreshUnreadCount: () => Promise<void>;
}

function resetListForRefetch(): Pick<
  NotificationStore,
  | 'nextPage'
  | 'nextCursor'
  | 'serverHasMore'
  | 'serverNextPage'
  | 'lastListFetchKey'
  | 'allItems'
  | 'visibleCount'
  | 'notifications'
  | 'hasMore'
> {
  return {
    nextPage: 1,
    nextCursor: null,
    serverHasMore: false,
    serverNextPage: 2,
    lastListFetchKey: null,
    allItems: [],
    visibleCount: 0,
    notifications: [],
    hasMore: false,
  };
}

export const useNotificationStore = create<NotificationStore>((set, get) => ({
  isOpen: false,
  isExpanded: false,
  unreadCount: 0,
  allItems: [],
  visibleCount: 0,
  notifications: [],
  loading: false,
  loadingMore: false,
  hasMore: false,
  nextPage: 1,
  nextCursor: null,
  serverNextPage: 2,
  serverHasMore: false,
  lastListFetchKey: null,
  filters: DEFAULT_FILTERS,
  sortBy: 'newest_first',
  projectOptions: [],
  projectOptionsFullyLoaded: false,
  currentUser: null,
  inviteResponseToast: null,
  respondedInviteIds: new Set<string>(),

  openPanel: () => set({ isOpen: true }),
  closePanel: () => set({ isOpen: false, isExpanded: false }),
  togglePanel: () => set((state) => ({ isOpen: !state.isOpen })),

  setExpanded: (expanded) => {
    set((state) => {
      const sourceLen = state.allItems.length > 0
        ? state.allItems.length
        : state.notifications.length;
      const visibleCount = expanded
        ? sourceLen
        : Math.min(NOTIFICATIONS_PAGE_SIZE, sourceLen);
      return {
        isExpanded: expanded,
        visibleCount,
        ...syncListView(state.allItems, visibleCount, state.serverHasMore, state.notifications),
      };
    });
  },

  setFilters: (patch) => {
    set((state) => ({
      filters: { ...state.filters, ...patch },
      ...resetListForRefetch(),
    }));
  },

  setSortBy: (sort) => {
    set({
      sortBy: sort,
      ...resetListForRefetch(),
    });
  },

  setCurrentUser: (user) => set({ currentUser: user }),
  setInviteResponseToast: (toast) => set({ inviteResponseToast: toast }),

  markInviteResponded: (notificationId) => {
    set((state) => {
      const next = new Set(state.respondedInviteIds);
      next.add(notificationId);
      return { respondedInviteIds: next };
    });
  },

  markAsRead: (id) => {
    const userId = get().currentUser?.id;
    apiMarkRead(id, userId).catch((err) => {
      console.warn(`Failed to mark notification ${id} as read on server:`, err);
      set((state) => {
        const item = state.allItems.find((notification) => notification.id === id);
        if (item?.status !== 'read') {
          return state;
        }
        const allItems = updateNotificationInList(state.allItems, id, (notification) => ({
          ...notification,
          status: 'unread' as const,
        }));
        return {
          allItems,
          unreadCount: state.unreadCount + 1,
          ...syncListView(allItems, state.visibleCount, state.serverHasMore),
        };
      });
    });

    set((state) => {
      const item = state.allItems.find((notification) => notification.id === id)
        ?? state.notifications.find((notification) => notification.id === id);
      const wasUnread = item?.status === 'unread';
      const allItems = state.allItems.length > 0
        ? updateNotificationInList(state.allItems, id, (notification) => ({
            ...notification,
            status: 'read' as const,
          }))
        : state.allItems;
      const notifications = state.allItems.length > 0
        ? syncListView(allItems, state.visibleCount, state.serverHasMore).notifications
        : state.notifications.map((notification) =>
            notification.id === id ? { ...notification, status: 'read' as const } : notification
          );
      return {
        allItems,
        notifications,
        unreadCount: wasUnread ? Math.max(0, state.unreadCount - 1) : state.unreadCount,
      };
    });
  },

  markAsUnread: (id) => {
    const userId = get().currentUser?.id;
    apiMarkUnread(id, userId).catch((err) => {
      console.warn(`Failed to mark notification ${id} as unread on server:`, err);
      set((state) => {
        const item = state.allItems.find((notification) => notification.id === id);
        if (item?.status !== 'unread') {
          return state;
        }
        const allItems = updateNotificationInList(state.allItems, id, (notification) => ({
          ...notification,
          status: 'read' as const,
        }));
        return {
          allItems,
          unreadCount: Math.max(0, state.unreadCount - 1),
          ...syncListView(allItems, state.visibleCount, state.serverHasMore),
        };
      });
    });

    set((state) => {
      const item = state.allItems.find((notification) => notification.id === id)
        ?? state.notifications.find((notification) => notification.id === id);
      const wasRead = item?.status === 'read';
      const allItems = state.allItems.length > 0
        ? updateNotificationInList(state.allItems, id, (notification) => ({
            ...notification,
            status: 'unread' as const,
          }))
        : state.allItems;
      const notifications = state.allItems.length > 0
        ? syncListView(allItems, state.visibleCount, state.serverHasMore).notifications
        : state.notifications.map((notification) =>
            notification.id === id ? { ...notification, status: 'unread' as const } : notification
          );
      return {
        allItems,
        notifications,
        unreadCount: wasRead ? state.unreadCount + 1 : state.unreadCount,
      };
    });
  },

  markAllAsRead: async () => {
    const userId = get().currentUser?.id;
    try {
      await apiMarkAllRead(userId);
      set((state) => {
        const markRead = (notification: Notification) => ({
          ...notification,
          status: 'read' as const,
        });
        const allItems = state.allItems.map(markRead);
        const notifications = state.notifications.map(markRead);
        return {
          allItems: state.allItems.length > 0 ? allItems : state.allItems,
          unreadCount: 0,
          ...syncListView(allItems, state.visibleCount, state.serverHasMore, notifications),
        };
      });
    } catch (error) {
      console.error('Failed to mark all notifications as read:', error);
      throw error;
    }
  },

  hideNotification: async (id) => {
    const userId = get().currentUser?.id;
    try {
      await apiHideNotification(id, userId);
      set((state) => {
        const item = state.allItems.find((notification) => notification.id === id)
          ?? state.notifications.find((notification) => notification.id === id);
        const wasUnread = item?.status === 'unread';
        const allItems = state.allItems.filter((notification) => notification.id !== id);
        if (allItems.length > 0) {
          const visibleCount = Math.min(state.visibleCount, allItems.length);
          return {
            allItems,
            visibleCount,
            unreadCount: wasUnread ? Math.max(0, state.unreadCount - 1) : state.unreadCount,
            ...syncListView(allItems, visibleCount, state.serverHasMore),
          };
        }
        return {
          allItems,
          notifications: state.notifications.filter((notification) => notification.id !== id),
          unreadCount: wasUnread ? Math.max(0, state.unreadCount - 1) : state.unreadCount,
        };
      });
    } catch (error) {
      console.error(`Failed to hide notification ${id}:`, error);
      throw error;
    }
  },

  deleteNotification: async (id) => {
    const userId = get().currentUser?.id;
    try {
      await apiDeleteNotification(id, userId);
      set((state) => {
        const item = state.allItems.find((notification) => notification.id === id)
          ?? state.notifications.find((notification) => notification.id === id);
        const wasUnread = item?.status === 'unread';
        const allItems = state.allItems.filter((notification) => notification.id !== id);
        if (allItems.length > 0) {
          const visibleCount = Math.min(state.visibleCount, allItems.length);
          return {
            allItems,
            visibleCount,
            unreadCount: wasUnread ? Math.max(0, state.unreadCount - 1) : state.unreadCount,
            ...syncListView(allItems, visibleCount, state.serverHasMore),
          };
        }
        return {
          allItems,
          notifications: state.notifications.filter((notification) => notification.id !== id),
          unreadCount: wasUnread ? Math.max(0, state.unreadCount - 1) : state.unreadCount,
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

  ensureProjectOptions: async () => {
    const state = get();
    if (state.projectOptionsFullyLoaded || !state.currentUser?.id) {
      return;
    }
    try {
      const projectOptions = await fetchNotificationProjectOptions(state.currentUser.id);
      set({ projectOptions, projectOptionsFullyLoaded: true });
    } catch (error) {
      console.error('Failed to load notification project options', error);
    }
  },

  loadNotifications: async (append, pageSize) => {
    const state = get();
    const userId = state.currentUser?.id;

    if (!userId) {
      console.warn('Cannot load notifications: user not authenticated');
      return;
    }

    if (!append && !state.isOpen) {
      return;
    }

    const fetchKey = buildListFetchKey(state.filters, state.sortBy);
    const clientPagination = usesClientSidePagination(state.filters);
    const pageSizeForDisplay = displayPageSize(state.isExpanded);

    if (!append) {
      if (state.loading) {
        return;
      }
      if (state.lastListFetchKey === fetchKey && state.allItems.length > 0) {
        if (!state.isExpanded) {
          const visibleCount = Math.min(pageSizeForDisplay, state.allItems.length);
          set({
            visibleCount,
            ...syncListView(state.allItems, visibleCount, state.serverHasMore),
          });
        }
        return;
      }
      set({ loading: true, ...resetListForRefetch() });
    } else if (state.loadingMore || state.loading) {
      return;
    } else if (clientPagination && state.visibleCount < state.allItems.length) {
      set({ loadingMore: true });
      const visibleCount = Math.min(
        state.visibleCount + pageSizeForDisplay,
        state.allItems.length
      );
      set({
        visibleCount,
        loadingMore: false,
        ...syncListView(state.allItems, visibleCount, state.serverHasMore),
      });
      return;
    } else {
      set({ loadingMore: true });
    }

    const pageToFetch = append
      ? (clientPagination ? state.serverNextPage : (state.nextPage ?? 1))
      : 1;
    const cursor = append && !clientPagination ? (state.nextCursor ?? undefined) : undefined;
    const requestedPageSize = pageSize
      ?? (clientPagination ? NOTIFICATIONS_MAX_PAGE_SIZE : pageSizeForDisplay);
    const effectivePageSize = Math.min(requestedPageSize, NOTIFICATIONS_MAX_PAGE_SIZE);

    try {
      const res = await fetchNotifications({
        search: state.filters.search || undefined,
        projectIds: state.filters.projectIds.length ? state.filters.projectIds : undefined,
        types: state.filters.types.length ? state.filters.types : undefined,
        priorities: state.filters.priorities.length ? state.filters.priorities : undefined,
        status: state.filters.status,
        sortBy: state.sortBy,
        pageSize: effectivePageSize,
        page: pageToFetch,
        cursor,
      }, userId);

      const serverHasMore = Boolean(res.nextPage ?? res.nextCursor);
      const projectOptions = clientPagination
        ? mergeProjectOptions(state.projectOptions, res.items)
        : state.projectOptions;

      if (!append) {
        const allItems = res.items;
        const visibleCount = clientPagination
          ? (state.isExpanded ? allItems.length : Math.min(pageSizeForDisplay, allItems.length))
          : allItems.length;
        set({
          allItems,
          visibleCount,
          serverHasMore,
          serverNextPage: res.nextPage ?? 2,
          nextPage: res.nextPage,
          nextCursor: res.nextCursor ?? null,
          projectOptions,
          lastListFetchKey: fetchKey,
          ...syncListView(allItems, visibleCount, serverHasMore),
        });
        return;
      }

      const allItems = [...state.allItems, ...res.items];
      const visibleCount = clientPagination
        ? state.visibleCount + (state.isExpanded
          ? res.items.length
          : Math.min(pageSizeForDisplay, res.items.length))
        : allItems.length;

      set({
        allItems,
        visibleCount,
        serverHasMore,
        serverNextPage: res.nextPage ?? state.serverNextPage,
        nextPage: res.nextPage ?? state.nextPage,
        nextCursor: res.nextCursor ?? null,
        projectOptions,
        ...syncListView(allItems, visibleCount, serverHasMore),
      });
    } catch (error) {
      console.error('Failed to load notifications', error);
    } finally {
      set({ loading: false, loadingMore: false });
    }
  },

  refreshUnreadCount: async () => {
    const userId = get().currentUser?.id;
    if (!userId) {
      console.warn('Cannot refresh unread count: user not authenticated');
      return;
    }
    const count = await fetchUnreadCount(userId);
    set({ unreadCount: count });
  },
}));
