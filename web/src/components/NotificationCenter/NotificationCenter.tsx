import { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

import expandIcon from '../../icons/expand.png';
import minimizeIcon from '../../icons/minimize.png';
import { useNotificationRealtime } from '../../hooks/useNotificationRealtime';
import { useNotificationStore } from '../../stores/notificationStore';
import type {
  NotificationStatus,
} from '../../types/notifications';

import { NotificationDetail } from './NotificationDetail';
import { NotificationFilters } from './NotificationFilters';
import { NotificationItem } from './NotificationItem';
import { NotificationSortDropdown } from './NotificationSortDropdown';

export function NotificationCenter() {
  const { t } = useTranslation('status');
  const { t: tEmpty } = useTranslation('emptyState');
  const { t: tNotifications } = useTranslation('notifications');
  useNotificationRealtime();

  const isOpen = useNotificationStore((s) => s.isOpen);
  const isExpanded = useNotificationStore((s) => s.isExpanded);
  const setExpanded = useNotificationStore((s) => s.setExpanded);
  const closePanel = useNotificationStore((s) => s.closePanel);
  const unreadCount = useNotificationStore((s) => s.unreadCount);
  const notifications = useNotificationStore((s) => s.notifications);
  const loading = useNotificationStore((s) => s.loading);
  const loadingMore = useNotificationStore((s) => s.loadingMore);
  const hasMore = useNotificationStore((s) => s.hasMore);
  const loadMore = useNotificationStore((s) => s.loadMore);
  const markAllAsRead = useNotificationStore((s) => s.markAllAsRead);
  const filters = useNotificationStore((s) => s.filters);
  const setFilters = useNotificationStore((s) => s.setFilters);
  const sortBy = useNotificationStore((s) => s.sortBy);
  const setSortBy = useNotificationStore((s) => s.setSortBy);
  const projectOptions = useNotificationStore((s) => s.projectOptions);
  const loadNotifications = useNotificationStore((s) => s.loadNotifications);
  const ensureProjectOptions = useNotificationStore((s) => s.ensureProjectOptions);

  const [filterOpen, setFilterOpen] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  // Draft filter state: only applied to the list when user clicks Apply
  const [draftProjectIds, setDraftProjectIds] = useState<string[]>([]);
  const [draftStatusRead, setDraftStatusRead] = useState(false);
  const [draftStatusUnread, setDraftStatusUnread] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const expandedListRef = useRef<HTMLDivElement>(null);
  /** Filter icon only — not the sort control — so the portaled popover does not cover the sort button. */
  const filterTriggerRef = useRef<HTMLButtonElement>(null);
  const filterPopoverRef = useRef<HTMLDivElement>(null);
  const [filterAnchor, setFilterAnchor] = useState<{ top: number; right: number } | null>(null);
  const [selectedNotificationId, setSelectedNotificationId] = useState<string | null>(null);

  // When entering expanded view, select first notification if none selected
  useEffect(() => {
    if (isExpanded && notifications.length > 0 && !selectedNotificationId) {
      setSelectedNotificationId(notifications[0].id);
    }
  }, [isExpanded, notifications, selectedNotificationId]);

  // When list changes (e.g. filters), keep selection valid: if current selection not in list, pick first
  useEffect(() => {
    if (!isExpanded || notifications.length === 0) return;
    const stillInList = selectedNotificationId && notifications.some((n) => n.id === selectedNotificationId);
    if (!stillInList) setSelectedNotificationId(notifications[0].id);
  }, [isExpanded, notifications, selectedNotificationId]);

  // Position filter dropdown in viewport (portal) so it is not clipped by panel overflow
  useLayoutEffect(() => {
    if (!filterOpen) {
      setFilterAnchor(null);
      return;
    }
    const el = filterTriggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setFilterAnchor({
      top: rect.bottom + 4,
      right: window.innerWidth - rect.right,
    });
  }, [filterOpen]);

  // Sync draft from applied filters when opening the filter dropdown
  useEffect(() => {
    if (filterOpen) {
      setDraftProjectIds(filters.projectIds);
      setDraftStatusRead(filters.status === 'read');
      setDraftStatusUnread(filters.status === 'unread');
      void ensureProjectOptions();
    }
  }, [filterOpen, filters.projectIds, filters.status, ensureProjectOptions]);

  // Close filter popover on outside click (sort button and rest of UI are "outside" the filter anchor + panel).
  useEffect(() => {
    if (!filterOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (filterTriggerRef.current?.contains(t)) return;
      if (filterPopoverRef.current?.contains(t)) return;
      setFilterOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [filterOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setSearchInput(filters.search);
  }, [isOpen, filters.search]);

  useEffect(() => {
    if (!isOpen) return;
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isExpanded) setExpanded(false);
        else closePanel();
      }
    };
    document.addEventListener('keydown', onEscape);
    return () => document.removeEventListener('keydown', onEscape);
  }, [isOpen, isExpanded, setExpanded, closePanel]);

  useEffect(() => {
    const t = setTimeout(() => {
      setFilters({ search: searchInput.trim() });
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput, setFilters]);

  // Load notification list when panel opens or filters change.
  // WebSocket handles live updates; unread-count syncs on connect without loading the list.
  useEffect(() => {
    if (!isOpen) return;
    loadNotifications(false);
  }, [isOpen, filters.search, filters.projectIds, filters.types, filters.priorities, filters.status, sortBy, loadNotifications]);

  // Lazy-load next page when user scrolls near bottom in either compact or expanded list.
  useEffect(() => {
    const onScrollNearBottom = (el: HTMLDivElement | null) => {
      if (!el || !hasMore || loadingMore || loading) return;
      const thresholdPx = 120;
      const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
      if (distanceFromBottom <= thresholdPx) {
        loadMore();
      }
    };

    const compactEl = listRef.current;
    const expandedEl = expandedListRef.current;

    const handleCompactScroll = () => onScrollNearBottom(compactEl);
    const handleExpandedScroll = () => onScrollNearBottom(expandedEl);

    compactEl?.addEventListener('scroll', handleCompactScroll);
    expandedEl?.addEventListener('scroll', handleExpandedScroll);

    return () => {
      compactEl?.removeEventListener('scroll', handleCompactScroll);
      expandedEl?.removeEventListener('scroll', handleExpandedScroll);
    };
  }, [hasMore, loadingMore, loading, loadMore, notifications.length, isExpanded]);

  const handleDraftProjectToggle = (id: string) => {
    setDraftProjectIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleApplyFilters = () => {
    const status: NotificationStatus | undefined =
      draftStatusRead && !draftStatusUnread
        ? 'read'
        : !draftStatusRead && draftStatusUnread
          ? 'unread'
          : undefined;
    setFilters({
      projectIds: draftProjectIds,
      priorities: [],
      status,
    });
    setFilterOpen(false);
  };

  const handleClearFilters = () => {
    setDraftProjectIds([]);
    setDraftStatusRead(false);
    setDraftStatusUnread(false);
    setFilters({
      projectIds: [],
      types: [],
      priorities: [],
      status: undefined,
      search: '',
    });
    setSearchInput('');
    setFilterOpen(false);
  };

  const draftFilterCount =
    draftProjectIds.length +
    (draftStatusRead !== draftStatusUnread ? 1 : 0);

  const selectedNotification = selectedNotificationId
    ? notifications.find((n) => n.id === selectedNotificationId) ?? null
    : null;

  // Expanded view: rendered into layout main-area slot (no overlay); main content is hidden but stays mounted.
  const expandedRoot =
    typeof document !== 'undefined' ? document.getElementById('notification-expanded-root') : null;

  if (isExpanded && expandedRoot) {
    const expandedContent = (
      <div
        ref={panelRef}
        className="notification-center-expanded-panel overflow-hidden rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-notification-panel)] shadow-lg"
        role="dialog"
        aria-label={tNotifications('panel?.expandedLabel')}
      >
          {/* Header (no border below) */}
          <div className="flex-shrink-0 flex items-center justify-between gap-2 bg-[var(--color-bg-notification-panel)] px-5 py-5">
            <div className="flex items-center gap-1.5">
              <h2 className="text-notification-title font-semibold text-[var(--color-text-primary)]">
                {tNotifications('panel?.title')}
              </h2>
              {unreadCount > 0 && (
                <span
                  className="flex-shrink-0 min-w-notification-badge h-notification-badge px-1.5 flex items-center justify-center rounded bg-[var(--color-bg-notification-badge)] text-[var(--color-text-primary)] text-notification-caption font-medium"
                  aria-label={tNotifications('panel?.unreadCountAria', { count: unreadCount })}
                >
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </div>
            <div className="flex items-center justify-end gap-0">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllAsRead}
                  className="text-notification-body font-medium text-[var(--color-accent-teal)] hover:underline mr-2"
                >
                  {tNotifications('panel?.markAllRead')}
                </button>
              )}
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="flex h-5 w-5 items-center justify-center rounded text-[var(--color-icon-default)] hover:bg-bg-hover"
                aria-label={tNotifications('panel?.minimizeAria')}
              >
                <img src={minimizeIcon} alt="" width={16} height={16} className="object-contain" />
              </button>
              <button
                type="button"
                onClick={() => { setExpanded(false); closePanel(); }}
                className="flex items-center justify-center w-5 h-5 rounded ml-1 text-[var(--color-icon-default)] hover:bg-bg-hover"
                aria-label={tNotifications('panel?.closeAria')}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>

          {/* Search + filters row (no border below) */}
          <div className="relative z-10 flex-shrink-0 flex items-center gap-2 bg-[var(--color-bg-notification-panel)] px-[var(--size-notification-list-padding-x)] py-2">
            <div className="flex-1 relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-tertiary)] pointer-events-none">
                <svg width="12" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20l-4.35-4.35" />
                </svg>
              </span>
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={tNotifications('panel?.searchPlaceholder')}
                className="notification-center-search-input w-full pl-9 pr-3 text-notification-body leading-normal rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-white)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-border-focus focus:border-transparent"
              />
            </div>
            <div className="relative flex-shrink-0 flex items-center">
              <button
                ref={filterTriggerRef}
                type="button"
                onClick={() => setFilterOpen((o) => !o)}
                className={`notification-center-action-btn h-10 w-10 flex items-center justify-center rounded-lg ${filterOpen ? 'text-[var(--color-accent-teal)]' : 'text-[var(--color-icon-default)]'} hover:opacity-90`}
                aria-label={tNotifications('panel?.filterAria')}
                aria-expanded={filterOpen}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M4 6h16M4 12h10M4 18h6" />
                </svg>
              </button>
              {filterOpen && filterAnchor && createPortal(
                <div ref={filterPopoverRef} className="fixed z-[var(--z-popover)]" style={{ top: filterAnchor.top, right: filterAnchor.right }}>
                  <NotificationFilters
                    projectOptions={projectOptions}
                    selectedProjectIds={draftProjectIds}
                    selectedStatusRead={draftStatusRead}
                    selectedStatusUnread={draftStatusUnread}
                    onStatusReadChange={setDraftStatusRead}
                    onStatusUnreadChange={setDraftStatusUnread}
                    onProjectToggle={handleDraftProjectToggle}
                    onClearAll={handleClearFilters}
                    onApply={handleApplyFilters}
                    activeCount={draftFilterCount}
                  />
                </div>,
                document.body
              )}
              <NotificationSortDropdown value={sortBy} onChange={setSortBy} onMenuOpen={() => setFilterOpen(false)} />
            </div>
          </div>

          {/* Two columns: same horizontal gap left + right as yellow highlight; top/bottom padding */}
          <div className="notification-center-expanded-split flex min-h-0 flex-1 flex-row items-stretch pb-[var(--size-notification-list-padding-x)] pl-[var(--size-notification-list-padding-x)] pr-[var(--size-notification-list-padding-x)] pt-[var(--size-notification-list-padding-x)]">
            <div className="flex h-full min-h-0 w-[380px] shrink-0 flex-col self-stretch border-r border-[var(--color-border-default)] bg-[var(--color-bg-notification-panel)]">
              {loading && notifications.length === 0 ? (
                <div className="flex flex-1 items-center justify-center py-12 text-[var(--color-text-tertiary)] text-notification-body">
                  {t('loading?.default')}
                </div>
              ) : notifications.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center px-4 py-12 text-center">
                  <p className="text-[var(--color-text-secondary)] text-notification-body">{tEmpty('notifications?.title')}</p>
                </div>
              ) : (
                <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                  <div ref={expandedListRef} className="min-h-0 flex-1 overflow-y-auto">
                    <div className="notification-center-card">
                      {notifications.map((n) => (
                        <NotificationItem
                          key={n.id}
                          notification={n}
                          isSelected={selectedNotificationId === n.id}
                          onSelect={setSelectedNotificationId}
                        />
                      ))}
                      {hasMore && (
                        <div className="w-full border-t border-[var(--color-border-default)] bg-[var(--color-bg-white)] py-3 px-4 text-notification-body text-[var(--color-text-tertiary)]">
                          {loadingMore ? t('loading?.default') : t('loading?.scrollToLoadMore')}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
            <div className="flex min-h-0 min-w-0 flex-1 flex-col self-stretch bg-[var(--color-bg-white)]">
              <NotificationDetail
                notification={selectedNotification}
              />
            </div>
          </div>
      </div>
    );
    return createPortal(expandedContent, expandedRoot);
  }

  if (!isOpen) return null;

  const panel = (
    <>
      <button
        type="button"
        className="fixed inset-0 z-[calc(var(--z-modal)-1)] bg-transparent"
        aria-label={tNotifications('panel?.closeAria')}
        onClick={closePanel}
      />
      <div
        ref={panelRef}
        className="fixed z-modal flex flex-col overflow-hidden notification-center-panel"
        style={{
          top: 'var(--size-header-height)',
          right: 'var(--spacing-md)',
          width: 'var(--size-notification-panel-width)',
        }}
        role="dialog"
        aria-label={tNotifications('panel?.label')}
      >
      {/* Header: title; count badge; expand (diagonal arrows) & close */}
      <div className="flex-shrink-0 flex items-center justify-between gap-2 px-5 py-5 bg-[var(--color-bg-notification-panel)]">
        <div className="flex items-center gap-1.5">
          <h2 className="text-notification-title font-semibold text-[var(--color-text-primary)]">
            {tNotifications('panel?.title')}
          </h2>
          {unreadCount > 0 && (
              <span
                className="flex-shrink-0 min-w-notification-badge h-notification-badge px-1.5 flex items-center justify-center rounded bg-[var(--color-bg-notification-badge)] text-[var(--color-text-primary)] text-notification-caption font-medium"
                aria-label={tNotifications('panel?.unreadCountAria', { count: unreadCount })}
              >
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
          )}
        </div>
        <div className="flex items-center justify-end gap-0">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllAsRead}
              className="text-notification-body font-medium text-[var(--color-accent-teal)] hover:underline mr-2"
            >
              {tNotifications('panel?.markAllRead')}
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="flex items-center justify-center w-5 h-5 rounded text-[var(--color-icon-default)] hover:bg-bg-hover"
            aria-label={tNotifications('panel?.expandAria')}
          >
            <img src={expandIcon} alt="" width={16} height={16} className="object-contain" />
          </button>
          <button
            type="button"
            onClick={closePanel}
            className="flex items-center justify-center w-5 h-5 rounded ml-1 text-[var(--color-icon-default)] hover:bg-bg-hover"
            aria-label={tNotifications('panel?.closeAria')}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      {/* Search bar: horizontal padding matches list so content aligns with notification cards */}
      <div className="relative z-10 flex-shrink-0 flex items-center gap-2 py-2 bg-[var(--color-bg-notification-panel)] px-[var(--size-notification-list-padding-x)]">
        <div className="flex-1 relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-tertiary)] pointer-events-none">
            <svg width="12" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-4.35-4.35" />
            </svg>
          </span>
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={tNotifications('panel?.searchPlaceholder')}
            className="notification-center-search-input w-full pl-9 pr-3 text-notification-body leading-normal rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-white)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-border-focus focus:border-transparent"
          />
        </div>
        <div className="relative flex-shrink-0 flex items-center">
          <button
            ref={filterTriggerRef}
            type="button"
            onClick={() => setFilterOpen((o) => !o)}
            className={`notification-center-action-btn h-10 w-10 flex items-center justify-center rounded-lg ${filterOpen ? 'text-[var(--color-accent-teal)]' : 'text-[var(--color-icon-default)]'} hover:opacity-90`}
            aria-label={tNotifications('panel?.filterAria')}
            aria-expanded={filterOpen}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 6h16M4 12h10M4 18h6" />
            </svg>
          </button>
          {filterOpen &&
            filterAnchor &&
            createPortal(
              <div
                ref={filterPopoverRef}
                className="fixed z-[var(--z-popover)]"
                style={{ top: filterAnchor.top, right: filterAnchor.right }}
              >
                <NotificationFilters
                  projectOptions={projectOptions}
                  selectedProjectIds={draftProjectIds}
                  selectedStatusRead={draftStatusRead}
                  selectedStatusUnread={draftStatusUnread}
                  onStatusReadChange={setDraftStatusRead}
                  onStatusUnreadChange={setDraftStatusUnread}
                  onProjectToggle={handleDraftProjectToggle}
                  onClearAll={handleClearFilters}
                  onApply={handleApplyFilters}
                  activeCount={draftFilterCount}
                />
              </div>,
              document.body
            )}
          <NotificationSortDropdown value={sortBy} onChange={setSortBy} onMenuOpen={() => setFilterOpen(false)} />
        </div>
      </div>

      {/* List: height grows with content; scrolls when content exceeds max-height (no empty gap when few items) */}
      <div
        ref={listRef}
        className="relative z-0 notification-center-list bg-[var(--color-bg-notification-panel)]"
      >
        {loading && notifications.length === 0 ? (
          <div className="flex items-center justify-center py-12 text-[var(--color-text-tertiary)] text-notification-body">
            {t('loading?.default')}
          </div>
        ) : notifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
            <p className="text-[var(--color-text-secondary)] text-notification-body">{tEmpty('notifications?.title')}</p>
            <p className="text-[var(--color-text-tertiary)] text-notification-caption mt-1">
              {tEmpty('notifications?.subtitle')}
            </p>
          </div>
        ) : (
          <div className="pt-1 pb-0">
            <div className="notification-center-card">
              {notifications.map((n) => (
                <NotificationItem
                  key={n.id}
                  notification={n}
                />
              ))}
              {hasMore && (
                <button
                  type="button"
                  onClick={loadMore}
                  disabled={loadingMore}
                  className="notification-center-load-more w-full border-t border-[var(--color-border-default)] bg-[var(--color-bg-white)] py-3 px-4 text-notification-body font-medium text-[var(--color-text-secondary)] disabled:opacity-60 hover:bg-[var(--color-bg-hover)]"
                >
                  {loadingMore ? t('loading?.default') : t('loading?.loadOlderNotifications')}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
    </>
  );

  return createPortal(panel, document.body);
}
