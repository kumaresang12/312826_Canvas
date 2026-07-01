import { useState, useEffect } from 'react';

import { useRiaiNotificationStore } from '../store/notificationStore';
import type { RiaiNotificationFiltersState } from '../store/notificationStore';
import type {
  RiaiNotification,
  RiaiNotificationSortOption,
  RiaiNotificationStatus,
  NotificationProjectOption,
} from '../types/riai-notifications';
import { useNotificationRealtime } from './useNotificationRealtime';

export interface RiaiNotificationCenterState {
  // Panel
  isOpen: boolean;
  isExpanded: boolean;
  setExpanded: (v: boolean) => void;
  closePanel: () => void;
  unreadCount: number;
  markAllAsRead: () => void;

  // List
  notifications: RiaiNotification[];
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  loadMore: () => void;

  // Filters + sort
  filters: RiaiNotificationFiltersState;
  setFilters: (patch: Partial<RiaiNotificationFiltersState>) => void;
  sortBy: RiaiNotificationSortOption;
  setSortBy: (v: RiaiNotificationSortOption) => void;
  projectOptions: NotificationProjectOption[];

  // Search (debounced internally — bind to an input)
  searchInput: string;
  setSearchInput: (v: string) => void;

  // Filter popover draft state
  filterOpen: boolean;
  setFilterOpen: (v: boolean) => void;
  draftProjectIds: string[];
  draftStatusRead: boolean;
  draftStatusUnread: boolean;
  setDraftStatusRead: (v: boolean) => void;
  setDraftStatusUnread: (v: boolean) => void;
  handleDraftProjectToggle: (id: string) => void;
  handleApplyFilters: () => void;
  handleClearFilters: () => void;
  draftFilterCount: number;

  // Selection (expanded view)
  selectedNotificationId: string | null;
  setSelectedNotificationId: (id: string) => void;
  selectedNotification: RiaiNotification | null;
}

/**
 * Headless brains for the RIAI notification center panel.
 *
 * Manages all state and side-effects: panel open/close, realtime subscription,
 * filter/sort/search (with debounce), draft filter state, expanded-view selection,
 * and pagination trigger logic.
 *
 * Renderers import this hook and own only DOM concerns (refs, layout measurement).
 */
export function useRiaiNotificationCenter(): RiaiNotificationCenterState {
  useNotificationRealtime();

  const isOpen        = useRiaiNotificationStore((s) => s.isOpen);
  const isExpanded    = useRiaiNotificationStore((s) => s.isExpanded);
  const setExpanded   = useRiaiNotificationStore((s) => s.setExpanded);
  const closePanel    = useRiaiNotificationStore((s) => s.closePanel);
  const unreadCount   = useRiaiNotificationStore((s) => s.unreadCount);
  const notifications = useRiaiNotificationStore((s) => s.notifications);
  const loading       = useRiaiNotificationStore((s) => s.loading);
  const loadingMore   = useRiaiNotificationStore((s) => s.loadingMore);
  const hasMore       = useRiaiNotificationStore((s) => s.hasMore);
  const loadMore      = useRiaiNotificationStore((s) => s.loadMore);
  const markAllAsRead = useRiaiNotificationStore((s) => s.markAllAsRead);
  const filters       = useRiaiNotificationStore((s) => s.filters);
  const setFilters    = useRiaiNotificationStore((s) => s.setFilters);
  const sortBy        = useRiaiNotificationStore((s) => s.sortBy);
  const setSortBy     = useRiaiNotificationStore((s) => s.setSortBy);
  const projectOptions    = useRiaiNotificationStore((s) => s.projectOptions);
  const loadNotifications = useRiaiNotificationStore((s) => s.loadNotifications);

  const [filterOpen, setFilterOpen] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [draftProjectIds, setDraftProjectIds] = useState<string[]>([]);
  const [draftStatusRead, setDraftStatusRead] = useState(false);
  const [draftStatusUnread, setDraftStatusUnread] = useState(false);
  const [selectedNotificationId, setSelectedNotificationId] = useState<string | null>(null);

  // Auto-select first notification when entering expanded view
  useEffect(() => {
    if (isExpanded && notifications.length > 0 && !selectedNotificationId) {
      setSelectedNotificationId(notifications[0].id);
    }
  }, [isExpanded, notifications, selectedNotificationId]);

  // Keep selection valid when the list changes (filters, etc.)
  useEffect(() => {
    if (!isExpanded || notifications.length === 0) return;
    const stillInList = selectedNotificationId && notifications.some((n) => n.id === selectedNotificationId);
    if (!stillInList) setSelectedNotificationId(notifications[0].id);
  }, [isExpanded, notifications, selectedNotificationId]);

  // Sync draft state from applied filters when opening the filter popover
  useEffect(() => {
    if (!filterOpen) return;
    setDraftProjectIds(filters.projectIds);
    setDraftStatusRead(filters.status === 'read');
    setDraftStatusUnread(filters.status === 'unread');
  }, [filterOpen, filters.projectIds, filters.status]);

  // Sync search input value when panel opens
  useEffect(() => {
    if (!isOpen) return;
    setSearchInput(filters.search);
  }, [isOpen, filters.search]);

  // Debounced search: apply to store after 300 ms of no typing
  useEffect(() => {
    const t = setTimeout(() => setFilters({ search: searchInput.trim() }), 300);
    return () => clearTimeout(t);
  }, [searchInput, setFilters]);

  // Load page 1 whenever panel opens or any filter/sort changes
  useEffect(() => {
    if (!isOpen) return;
    loadNotifications(false);
  }, [isOpen, filters.search, filters.projectIds, filters.types, filters.priorities, filters.status, sortBy, loadNotifications]);

  const handleDraftProjectToggle = (id: string) =>
    setDraftProjectIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);

  const handleApplyFilters = () => {
    const status: RiaiNotificationStatus | undefined =
      draftStatusRead && !draftStatusUnread ? 'read'
      : !draftStatusRead && draftStatusUnread ? 'unread'
      : undefined;
    setFilters({ projectIds: draftProjectIds, priorities: [], status });
    setFilterOpen(false);
  };

  const handleClearFilters = () => {
    setDraftProjectIds([]);
    setDraftStatusRead(false);
    setDraftStatusUnread(false);
    setFilters({ projectIds: [], types: [], priorities: [], status: undefined, search: '' });
    setSearchInput('');
    setFilterOpen(false);
  };

  const draftFilterCount = draftProjectIds.length + (draftStatusRead !== draftStatusUnread ? 1 : 0);
  const selectedNotification = selectedNotificationId
    ? (notifications.find((n) => n.id === selectedNotificationId) ?? null)
    : null;

  return {
    isOpen, isExpanded, setExpanded, closePanel, unreadCount, markAllAsRead,
    notifications, loading, loadingMore, hasMore, loadMore,
    filters, setFilters, sortBy, setSortBy, projectOptions,
    searchInput, setSearchInput,
    filterOpen, setFilterOpen,
    draftProjectIds, draftStatusRead, draftStatusUnread,
    setDraftStatusRead, setDraftStatusUnread,
    handleDraftProjectToggle, handleApplyFilters, handleClearFilters, draftFilterCount,
    selectedNotificationId, setSelectedNotificationId, selectedNotification,
  };
}
