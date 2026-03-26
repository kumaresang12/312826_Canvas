import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';

import { ROUTE_PATHS } from '../../router/routes';
import { useNotificationStore } from '../../stores/notificationStore';
import type { Notification } from '../../types/notifications';

import { NotificationIcon } from './notificationIcons';

/** Max description length for 2-line clamp at 14px in notification panel (~48 chars/line). */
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

const priorityTagClasses: Record<string, string> = {
  High:
    'bg-[var(--color-notification-priority-high-bg)] text-[var(--color-notification-priority-high-text)]',
  Medium:
    'bg-[var(--color-notification-priority-medium-bg)] text-[var(--color-notification-priority-medium-text)]',
  Low:
    'bg-[var(--color-notification-priority-low-bg)] text-[var(--color-notification-priority-low-text)]',
};

const priorityIconClasses: Record<string, string> = {
  High:
    'bg-[var(--color-notification-priority-high-bg)] text-[var(--color-notification-priority-high-text)]',
  Medium:
    'bg-[var(--color-notification-priority-medium-bg)] text-[var(--color-notification-priority-medium-text)]',
  Low:
    'bg-[var(--color-notification-priority-low-bg)] text-[var(--color-notification-priority-low-text)]',
};

interface NotificationItemProps {
  notification: Notification;
  /** When set, row click selects instead of only marking as read (used in expanded view). */
  isSelected?: boolean;
  onSelect?: (id: string) => void;
}

export function NotificationItem({ notification, isSelected, onSelect }: NotificationItemProps) {
  const markAsRead = useNotificationStore((s) => s.markAsRead);
  const markAsUnread = useNotificationStore((s) => s.markAsUnread);
  const closePanel = useNotificationStore((s) => s.closePanel);
  // Hide/Delete: commented per design (menu shows only Mark as read/unread). Uncomment when needed.
  // const hideNotification = useNotificationStore((s) => s.hideNotification);
  // const deleteNotification = useNotificationStore((s) => s.deleteNotification);
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<{ top: number; right: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuPortalRef = useRef<HTMLDivElement>(null);

  const isUnread = notification.status === 'unread';
  const hasTaskAction = Boolean(notification.taskContext);
  const relatedLabel = notification.relatedObject.projectName ?? notification.relatedObject.name;

  const handleClick = () => {
    if (onSelect) {
      onSelect(notification.id);
    } else if (isUnread) {
      markAsRead(notification.id);
    }
  };

  const handleGoToTask = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!notification.taskContext) return;
    const { projectId, projectName, journeyId, stepId, taskStatus } = notification.taskContext;
    if (taskStatus === 'completed' || taskStatus === 'reassigned') {
      // Show status message; for now still navigate
    }
    if (isUnread) {
      markAsRead(notification.id);
    }
    // Use URL path so when already on project/journey screen the route param changes and the session loads.
    // State matches Sidebar "Recent Sessions" for useSession resume/hydration.
    closePanel();
    const path = `${ROUTE_PATHS.PLAYGROUND}/${projectId}`;
    navigate(path, {
      state: {
        sessionId: projectId,
        conversationTitle: projectName ?? notification.relatedObject?.name,
        journey_ids: journeyId ? [journeyId] : [],
        project_id: projectId,
        projectId,
        stepId,
      },
    });
    setMenuOpen(false);
  };

  const handleMarkAsRead = (e: React.MouseEvent) => {
    e.stopPropagation();
    markAsRead(notification.id);
    setMenuOpen(false);
  };

  const handleMarkAsUnread = (e: React.MouseEvent) => {
    e.stopPropagation();
    markAsUnread(notification.id);
    setMenuOpen(false);
  };

  // Hide/Delete handlers: commented per design. Uncomment when Hide/Delete are re-enabled in the menu.
  // const handleHide = (e: React.MouseEvent) => {
  //   e.stopPropagation();
  //   hideNotification(notification.id);
  //   setMenuOpen(false);
  // };
  // const handleDelete = (e: React.MouseEvent) => {
  //   e.stopPropagation();
  //   deleteNotification(notification.id);
  //   setMenuOpen(false);
  // };

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      const inTrigger = menuRef.current?.contains(target);
      const inMenu = menuPortalRef.current?.contains(target);
      if (!inTrigger && !inMenu) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleClick}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleClick();
        }
      }}
      className={`notification-item-row flex gap-3 px-4 py-3 text-left transition-colors border-b border-[var(--color-border-default)] last:border-b-0 ${isSelected ? 'bg-[var(--color-bg-notification-selected)] border-l-4 border-l-[var(--color-accent-teal)]' : 'hover:bg-[var(--color-bg-hover)]'}`}
      aria-label={`${notification.title}, ${isUnread ? 'unread' : 'read'}`}
    >
      <div className="flex items-start gap-3 flex-1 min-w-0">
        <span
          className={`notification-icon-badge relative flex-shrink-0 w-8 h-8 flex items-center justify-center ${priorityIconClasses[notification.priority] ?? 'bg-[var(--color-bg-muted)] text-[var(--color-icon-default)]'}`}
        >
          <NotificationIcon iconKey={notification.icon} width={20} height={20} />
          {isUnread && (
            <span
              className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[var(--color-success)] border-2 border-[var(--color-white)]"
              aria-hidden
            />
          )}
        </span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span
              className={`text-notification-title leading-snug text-[var(--color-text-primary)] ${isUnread ? 'font-medium' : 'font-normal'}`}
            >
              {notification.title}
            </span>
            <span
              className={`notification-priority-tag flex-shrink-0 text-notification-caption font-medium px-2 py-1 ${priorityTagClasses[notification.priority] ?? 'bg-[var(--color-bg-muted)] text-[var(--color-text-secondary)]'}`}
            >
              {notification.priority}
            </span>
          </div>
          <p className="notification-item-description text-notification-body text-[var(--color-text-secondary)] mt-2 mb-2">
            {notification.description.length > MAX_DESCRIPTION_LENGTH
              ? `${notification.description.slice(0, MAX_DESCRIPTION_LENGTH).trim()}…`
              : notification.description}
          </p>
          <div className="flex items-center justify-between gap-3 min-w-0">
            <span className="text-notification-caption text-[var(--color-text-tertiary)] flex-1 min-w-0 truncate flex items-center gap-1">
              <span className="shrink-0">{formatRelativeTime(notification.createdAt)}</span>
              {relatedLabel && (
                <>
                  <span className="shrink-0"> · </span>
                  <span className="min-w-0 truncate" title={relatedLabel}>{relatedLabel}</span>
                </>
              )}
            </span>
            {hasTaskAction && (
              <button
                type="button"
                onClick={handleGoToTask}
                className="notification-view-task-btn text-notification-caption font-medium hover:underline shrink-0 px-2 py-1"
              >
                View Task <span className="notification-view-task-arrow" aria-hidden>→</span>
              </button>
            )}
          </div>
        </div>
      </div>
      <div className="flex-shrink-0 relative" ref={menuRef}>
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
            <circle cx="12" cy="6" r="1.5" />
            <circle cx="12" cy="12" r="1.5" />
            <circle cx="12" cy="18" r="1.5" />
          </svg>
        </button>
        {menuOpen &&
          menuAnchor &&
          createPortal(
            <div
              ref={menuPortalRef}
              className="fixed z-[var(--z-popover)] py-1 min-w-[140px] bg-[var(--color-bg-white)] border border-[var(--color-border-default)] rounded-lg shadow-dropdown text-notification-body"
              role="menu"
              style={{ top: menuAnchor.top, right: menuAnchor.right }}
            >
              {isUnread ? (
                <button
                  type="button"
                  onClick={handleMarkAsRead}
                  className="notification-options-menuitem w-full px-3 py-2 text-left text-notification-body text-[var(--color-text-primary)] hover:bg-bg-hover rounded-lg"
                  role="menuitem"
                >
                  Mark as read
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleMarkAsUnread}
                  className="notification-options-menuitem w-full px-3 py-2 text-left text-notification-body text-[var(--color-text-primary)] hover:bg-bg-hover rounded-lg"
                  role="menuitem"
                >
                  Mark as unread
                </button>
              )}
              {/* Hide / Delete: commented per design (menu shows only Mark as read/unread). Uncomment to re-enable.
              <button type="button" onClick={handleHide} className="..." role="menuitem">Hide</button>
              <button type="button" onClick={handleDelete} className="... text-[var(--color-danger)]" role="menuitem">Delete</button>
              */}
            </div>,
            document.body
          )}
      </div>
    </div>
  );
}
