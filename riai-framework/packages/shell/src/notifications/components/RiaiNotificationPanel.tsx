import { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';

import { useRiaiNotificationCenter } from '../hooks/useRiaiNotificationCenter';

import { RiaiNotificationDetail } from './RiaiNotificationDetail';
import { RiaiNotificationFilters } from './RiaiNotificationFilters';
import { RiaiNotificationItem } from './RiaiNotificationItem';
import { RiaiNotificationSortDropdown } from './RiaiNotificationSortDropdown';

const ExpandIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
  </svg>
);

const MinimizeIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M4 14h6v6M20 10h-6V4M14 10l6-6M3 21l6-6" />
  </svg>
);

const CloseIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
    <path d="M18 6L6 18M6 6l12 12" />
  </svg>
);

/**
 * Default RIAI notification panel renderer.
 *
 * Owns only DOM concerns: refs, layout measurement for the filter popover anchor,
 * scroll-to-load-more wiring, and Escape key handling.
 *
 * All state and side-effects live in useRiaiNotificationCenter — import that hook
 * to build a custom renderer without changing any business logic.
 */
export function RiaiNotificationPanel() {
  const center = useRiaiNotificationCenter();

  // DOM-only refs and state — not business logic
  const panelRef          = useRef<HTMLDivElement>(null);
  const listRef           = useRef<HTMLDivElement>(null);
  const expandedListRef   = useRef<HTMLDivElement>(null);
  const filterTriggerRef  = useRef<HTMLButtonElement>(null);
  const filterPopoverRef  = useRef<HTMLDivElement>(null);
  const [filterAnchor, setFilterAnchor] = useState<{ top: number; right: number } | null>(null);

  // Escape: collapse or close
  useEffect(() => {
    if (!center.isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (center.isExpanded) center.setExpanded(false);
      else center.closePanel();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [center.isOpen, center.isExpanded, center.setExpanded, center.closePanel]);

  // Filter popover anchor — measure trigger position on open
  useLayoutEffect(() => {
    if (!center.filterOpen) { setFilterAnchor(null); return; }
    const el = filterTriggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setFilterAnchor({ top: rect.bottom + 4, right: window.innerWidth - rect.right });
  }, [center.filterOpen]);

  // Close filter popover on outside click
  useEffect(() => {
    if (!center.filterOpen) return;
    const handler = (e: MouseEvent) => {
      const t = e.target as Node;
      if (filterTriggerRef.current?.contains(t)) return;
      if (filterPopoverRef.current?.contains(t)) return;
      center.setFilterOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [center.filterOpen, center.setFilterOpen]);

  // Scroll-to-load-more: watch both list containers
  useEffect(() => {
    const check = (el: HTMLDivElement | null) => {
      if (!el || !center.hasMore || center.loadingMore || center.loading) return;
      if (el.scrollHeight - el.scrollTop - el.clientHeight <= 120) center.loadMore();
    };
    const compactEl  = listRef.current;
    const expandedEl = expandedListRef.current;
    const onCompact  = () => check(compactEl);
    const onExpanded = () => check(expandedEl);
    compactEl?.addEventListener('scroll', onCompact);
    expandedEl?.addEventListener('scroll', onExpanded);
    return () => {
      compactEl?.removeEventListener('scroll', onCompact);
      expandedEl?.removeEventListener('scroll', onExpanded);
    };
  }, [center.hasMore, center.loadingMore, center.loading, center.loadMore, center.notifications.length, center.isExpanded]);

  // Expanded view portals into #notification-expanded-root when the host provides it; falls back to body.
  const expandedRoot =
    typeof document !== 'undefined'
      ? (document.getElementById('notification-expanded-root') ?? document.body)
      : null;

  const filterBar = (
    <div className="relative z-10 flex-shrink-0 flex items-center gap-2 bg-[var(--color-bg-notification-panel)] px-[var(--size-notification-list-padding-x)] py-2">
      <div className="flex-1 relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-tertiary)] pointer-events-none">
          <svg width="12" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <circle cx="11" cy="11" r="7" /><path d="M20 20l-4.35-4.35" />
          </svg>
        </span>
        <input
          type="text"
          value={center.searchInput}
          onChange={(e) => center.setSearchInput(e.target.value)}
          placeholder="Search"
          className="notification-center-search-input w-full pl-9 pr-3 text-notification-body leading-normal rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-white)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-border-focus focus:border-transparent"
        />
      </div>
      <div className="relative flex-shrink-0 flex items-center">
        <button
          ref={filterTriggerRef}
          type="button"
          onClick={() => center.setFilterOpen(!center.filterOpen)}
          className={`notification-center-action-btn h-10 w-10 flex items-center justify-center rounded-lg ${center.filterOpen ? 'text-[var(--color-accent-teal)]' : 'text-[var(--color-icon-default)]'} hover:opacity-90`}
          aria-label="Filter notifications"
          aria-expanded={center.filterOpen}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="M4 6h16M4 12h10M4 18h6" />
          </svg>
        </button>
        {center.filterOpen && filterAnchor && createPortal(
          <div ref={filterPopoverRef} className="fixed z-[var(--z-popover)]" style={{ top: filterAnchor.top, right: filterAnchor.right }}>
            <RiaiNotificationFilters
              projectOptions={center.projectOptions}
              selectedProjectIds={center.draftProjectIds}
              selectedStatusRead={center.draftStatusRead}
              selectedStatusUnread={center.draftStatusUnread}
              onStatusReadChange={center.setDraftStatusRead}
              onStatusUnreadChange={center.setDraftStatusUnread}
              onProjectToggle={center.handleDraftProjectToggle}
              onClearAll={center.handleClearFilters}
              onApply={center.handleApplyFilters}
              activeCount={center.draftFilterCount}
            />
          </div>,
          document.body,
        )}
        <RiaiNotificationSortDropdown value={center.sortBy} onChange={center.setSortBy} onMenuOpen={() => center.setFilterOpen(false)} />
      </div>
    </div>
  );

  const header = (expanded: boolean) => (
    <div className="flex-shrink-0 flex items-center justify-between gap-2 bg-[var(--color-bg-notification-panel)] px-5 py-5">
      <div className="flex items-center gap-1.5">
        <h2 className="text-notification-title font-semibold text-[var(--color-text-primary)]">Notifications</h2>
        {center.unreadCount > 0 && (
          <span
            className="flex-shrink-0 min-w-notification-badge h-notification-badge px-1.5 flex items-center justify-center rounded bg-[var(--color-bg-notification-badge)] text-[var(--color-text-primary)] text-notification-caption font-medium"
            aria-label={`${center.unreadCount} unread`}
          >
            {center.unreadCount > 99 ? '99+' : center.unreadCount}
          </span>
        )}
      </div>
      <div className="flex items-center gap-0">
        {center.unreadCount > 0 && (
          <button type="button" onClick={center.markAllAsRead} className="text-notification-body font-medium text-[var(--color-accent-teal)] hover:underline mr-2">
            Mark all read
          </button>
        )}
        {expanded ? (
          <button type="button" onClick={() => center.setExpanded(false)} className="flex h-5 w-5 items-center justify-center rounded text-[var(--color-icon-default)] hover:bg-bg-hover" aria-label="Minimize">
            <MinimizeIcon />
          </button>
        ) : (
          <button type="button" onClick={() => center.setExpanded(true)} className="flex h-5 w-5 items-center justify-center rounded text-[var(--color-icon-default)] hover:bg-bg-hover" aria-label="Expand">
            <ExpandIcon />
          </button>
        )}
        <button type="button" onClick={() => { if (expanded) center.setExpanded(false); center.closePanel(); }} className="flex items-center justify-center w-5 h-5 rounded ml-1 text-[var(--color-icon-default)] hover:bg-bg-hover" aria-label="Close">
          <CloseIcon />
        </button>
      </div>
    </div>
  );

  // ── Expanded view ────────────────────────────────────────────────────────────
  if (center.isExpanded && expandedRoot) {
    return createPortal(
      <div ref={panelRef} className="notification-center-expanded-panel overflow-hidden rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-notification-panel)] shadow-lg" role="dialog" aria-label="Notifications (expanded)">
        {header(true)}
        {filterBar}
        <div className="notification-center-expanded-split flex min-h-0 flex-1 flex-row items-stretch p-[var(--size-notification-list-padding-x)]">
          <div className="flex h-full min-h-0 w-[380px] shrink-0 flex-col self-stretch border-r border-[var(--color-border-default)]">
            {center.loading && center.notifications.length === 0 ? (
              <div className="flex flex-1 items-center justify-center py-12 text-[var(--color-text-tertiary)] text-notification-body">Loading…</div>
            ) : center.notifications.length === 0 ? (
              <div className="flex flex-1 items-center justify-center py-12 text-notification-body text-[var(--color-text-secondary)]">No notifications yet.</div>
            ) : (
              <div ref={expandedListRef} className="min-h-0 flex-1 overflow-y-auto">
                <div className="notification-center-card">
                  {center.notifications.map((n) => (
                    <RiaiNotificationItem key={n.id} notification={n} isSelected={center.selectedNotificationId === n.id} onSelect={center.setSelectedNotificationId} />
                  ))}
                  {center.hasMore && (
                    <div className="w-full border-t border-[var(--color-border-default)] py-3 px-4 text-notification-body text-[var(--color-text-tertiary)]">
                      {center.loadingMore ? 'Loading…' : 'Scroll to load more'}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
          <div className="flex min-h-0 min-w-0 flex-1 flex-col self-stretch bg-[var(--color-bg-white)]">
            <RiaiNotificationDetail notification={center.selectedNotification} />
          </div>
        </div>
      </div>,
      expandedRoot,
    );
  }

  // ── Compact dropdown ─────────────────────────────────────────────────────────
  if (!center.isOpen) return null;

  return createPortal(
    <>
      <button type="button" className="fixed inset-0 z-[calc(var(--z-modal)-1)] bg-transparent" aria-label="Close notifications" onClick={center.closePanel} />
      <div
        ref={panelRef}
        className="fixed z-modal flex flex-col overflow-hidden notification-center-panel"
        style={{ top: 'var(--size-header-height)', right: 'var(--spacing-md)', width: 'var(--size-notification-panel-width)' }}
        role="dialog"
        aria-label="Notifications"
      >
        {header(false)}
        {filterBar}
        <div ref={listRef} className="relative z-0 notification-center-list bg-[var(--color-bg-notification-panel)]">
          {center.loading && center.notifications.length === 0 ? (
            <div className="flex items-center justify-center py-12 text-[var(--color-text-tertiary)] text-notification-body">Loading…</div>
          ) : center.notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
              <p className="text-[var(--color-text-secondary)] text-notification-body">No notifications yet.</p>
              <p className="text-[var(--color-text-tertiary)] text-notification-caption mt-1">Notifications for your projects will appear here.</p>
            </div>
          ) : (
            <div className="pt-1">
              <div className="notification-center-card">
                {center.notifications.map((n) => (
                  <RiaiNotificationItem key={n.id} notification={n} />
                ))}
                {center.hasMore && (
                  <button type="button" onClick={center.loadMore} disabled={center.loadingMore}
                    className="notification-center-load-more w-full border-t border-[var(--color-border-default)] bg-[var(--color-bg-white)] py-3 px-4 text-notification-body font-medium text-[var(--color-text-secondary)] disabled:opacity-60 hover:bg-[var(--color-bg-hover)]">
                    {center.loadingMore ? 'Loading…' : 'Load Older Notifications'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </>,
    document.body,
  );
}
