import React from 'react';

/**
 * Minimal notification data shape expected by this component.
 * Structurally compatible with ShellNotification from @riai/canvas-contracts —
 * callers can pass a ShellNotification (or any extension of it) directly.
 */
export interface NotificationItemData {
  id: string;
  title: string;
  description?: string;
  createdAt: string;
  status: 'read' | 'unread';
}

export interface NotificationItemProps {
  notification: NotificationItemData;
  isSelected?: boolean;
  /** Slot for action buttons / 3-dot menu rendered on the right. */
  renderActions?: () => React.ReactNode;
  onClick?: () => void;
  className?: string;
}

/** Relative time label — e.g. "2h ago", "just now". No external dep. */
function relativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

/**
 * Generic notification card. Presentational only — no data, no store.
 *
 * Layout: [icon slot] [title + description] [timestamp + actions]
 * The icon slot is empty by default; products supply it via a parent wrapper.
 *
 * Read/unread state drives the dot indicator and title weight.
 * Selected state (for expanded detail view) adds a highlight background.
 */
export const NotificationItem: React.FC<NotificationItemProps> = ({
  notification,
  isSelected = false,
  renderActions,
  onClick,
  className,
}) => {
  const isUnread = notification.status === 'unread';

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onClick?.(); }}
      className={[
        'canvas-notification-item',
        isUnread ? 'canvas-notification-item--unread' : '',
        isSelected ? 'canvas-notification-item--selected' : '',
        className,
      ].filter(Boolean).join(' ')}
      style={{
        display: 'flex',
        gap: '12px',
        alignItems: 'flex-start',
        padding: '12px 16px',
        cursor: onClick ? 'pointer' : 'default',
        background: isSelected
          ? 'var(--color-bg-notification-selected, var(--color-bg-hover))'
          : 'transparent',
        borderBottom: '1px solid var(--color-border-default)',
        position: 'relative',
      }}
    >
      {/* Unread indicator dot */}
      {isUnread && (
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: '6px',
            top: '50%',
            transform: 'translateY(-50%)',
            width: '6px',
            height: '6px',
            borderRadius: '50%',
            background: 'var(--color-success)',
            flexShrink: 0,
          }}
        />
      )}

      {/* Main content */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontWeight: isUnread ? 600 : 400,
            fontSize: 'var(--text-sm, 13px)',
            color: 'var(--color-text-primary)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {notification.title}
        </div>
        {notification.description && (
          <div
            style={{
              fontSize: 'var(--text-xs, 12px)',
              color: 'var(--color-text-secondary)',
              marginTop: '2px',
              overflow: 'hidden',
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
            }}
          >
            {notification.description}
          </div>
        )}
        <div
          style={{
            fontSize: 'var(--text-xs, 12px)',
            color: 'var(--color-text-tertiary)',
            marginTop: '4px',
          }}
        >
          {relativeTime(notification.createdAt)}
        </div>
      </div>

      {/* Actions slot */}
      {renderActions && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{ flexShrink: 0 }}
        >
          {renderActions()}
        </div>
      )}
    </div>
  );
};
