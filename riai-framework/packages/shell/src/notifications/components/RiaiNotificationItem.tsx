import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';

import { useRiaiNotificationActions } from '../hooks/useRiaiNotificationActions';
import type { RiaiNotification } from '../types/riai-notifications';

import { NotificationIcon } from './notificationIcons';

const MAX_DESCRIPTION_LENGTH = 100;

function formatRelativeTime(createdAt: string | number): string {
  const d = typeof createdAt === 'number' ? new Date(createdAt) : new Date(createdAt);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return d.toLocaleDateString();
}

interface RiaiNotificationItemProps {
  notification: RiaiNotification;
  /** When set, row click selects instead of only marking as read (expanded view). */
  isSelected?: boolean;
  onSelect?: (id: string) => void;
}

export function RiaiNotificationItem({ notification, isSelected, onSelect }: RiaiNotificationItemProps) {
  const actions = useRiaiNotificationActions(notification);

  // 3-dot menu — pure DOM/layout state, not business logic
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<{ top: number; right: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuPortalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!menuRef.current?.contains(t) && !menuPortalRef.current?.contains(t)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

  const handleClick = () => {
    if (onSelect) onSelect(notification.id);
    else if (actions.isUnread) actions.handleMarkAsRead();
  };

  const relatedLabel = notification.relatedObject.projectName ?? notification.relatedObject.name;
  const description = notification.description.length > MAX_DESCRIPTION_LENGTH
    ? `${notification.description.slice(0, MAX_DESCRIPTION_LENGTH).trim()}…`
    : notification.description;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleClick}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleClick(); }
      }}
      className={`notification-item-row flex gap-3 px-4 py-3 text-left transition-colors border-b border-[var(--color-border-default)] last:border-b-0 ${isSelected ? 'bg-[var(--color-bg-notification-selected)] border-l-4 border-l-[var(--color-accent-teal)]' : 'hover:bg-[var(--color-bg-hover)]'}`}
      aria-label={`${notification.title}, ${actions.isUnread ? 'unread' : 'read'}`}
    >
      <div className="flex items-start gap-3 flex-1 min-w-0">
        <span className="notification-icon-badge relative flex h-8 w-8 flex-shrink-0 items-center justify-center bg-[var(--color-bg-muted)] text-[var(--color-icon-default)]">
          <NotificationIcon iconKey={notification.icon} size={20} />
          {actions.isUnread && (
            <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[var(--color-success)] border-2 border-[var(--color-white)]" aria-hidden />
          )}
        </span>
        <div className="flex-1 min-w-0">
          <span className={`text-notification-title leading-snug text-[var(--color-text-primary)] ${actions.isUnread ? 'font-medium' : 'font-normal'}`}>
            {notification.title}
          </span>
          <p className="notification-item-description text-notification-body text-[var(--color-text-secondary)] mt-2 mb-2">
            {description}
          </p>
          <span className="text-notification-caption text-[var(--color-text-tertiary)] flex items-center gap-1 min-w-0 truncate">
            <span className="shrink-0">{formatRelativeTime(notification.createdAt)}</span>
            {relatedLabel && (
              <>
                <span className="shrink-0"> · </span>
                <span className="min-w-0 truncate" title={relatedLabel}>{relatedLabel}</span>
              </>
            )}
          </span>
        </div>
      </div>

      {/* Right column: 3-dots at top, action button at bottom */}
      <div className="flex flex-shrink-0 flex-col items-end justify-between self-stretch">
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              const rect = (e.currentTarget as HTMLButtonElement).getBoundingClientRect();
              setMenuAnchor({ top: rect.bottom + 4, right: window.innerWidth - rect.right });
              setMenuOpen((o) => !o);
            }}
            className="rounded-lg text-[var(--color-icon-default)] hover:bg-bg-hover"
            aria-label="Notification options"
            aria-expanded={menuOpen}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <circle cx="12" cy="6" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="12" cy="18" r="1.5" />
            </svg>
          </button>
          {menuOpen && menuAnchor && createPortal(
            <div
              ref={menuPortalRef}
              className="fixed z-[var(--z-popover)] py-1 min-w-[140px] bg-[var(--color-bg-white)] border border-[var(--color-border-default)] rounded-lg shadow-dropdown"
              role="menu"
              style={{ top: menuAnchor.top, right: menuAnchor.right }}
            >
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); actions.isUnread ? actions.handleMarkAsRead() : actions.handleMarkAsUnread(); setMenuOpen(false); }}
                className="notification-options-menuitem w-full px-3 py-2 text-left text-notification-body text-[var(--color-text-primary)] hover:bg-bg-hover rounded-lg"
                role="menuitem"
              >
                {actions.isUnread ? 'Mark as read' : 'Mark as unread'}
              </button>
            </div>,
            document.body,
          )}
        </div>

        {actions.showTaskButton && (
          <button type="button" onClick={(e) => { e.stopPropagation(); void actions.handleGoToTask(); }}
            className="notification-view-task-btn text-notification-caption font-medium px-2 py-1">
            View Task <span className="notification-view-task-arrow" aria-hidden>→</span>
          </button>
        )}
        {actions.hasExportAction && (
          <button type="button" onClick={(e) => { e.stopPropagation(); void actions.handleDownload(); }}
            disabled={actions.isDownloading}
            className="notification-download-btn text-notification-caption font-medium px-2 py-1 disabled:opacity-50 disabled:cursor-not-allowed">
            {actions.isDownloading ? 'Downloading…' : 'Download'} <span aria-hidden>↓</span>
          </button>
        )}
        {actions.hasCollabInviteAction && (
          <div className="flex items-center gap-2">
            <button type="button" onClick={(e) => { e.stopPropagation(); void actions.handleInviteResponse('accept'); }}
              disabled={actions.isSubmittingInviteResponse}
              className="notification-view-task-btn text-notification-caption font-medium px-2 py-1 disabled:opacity-50 disabled:cursor-not-allowed">
              {actions.isSubmittingInviteResponse ? 'Processing…' : 'Accept'}
            </button>
            <button type="button" onClick={(e) => { e.stopPropagation(); void actions.handleInviteResponse('decline'); }}
              disabled={actions.isSubmittingInviteResponse}
              className="notification-view-task-btn text-notification-caption font-medium px-2 py-1 disabled:opacity-50 disabled:cursor-not-allowed">
              {actions.isSubmittingInviteResponse ? 'Processing…' : 'Decline'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
