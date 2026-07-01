import React from 'react';

export interface NotificationBellProps {
  /** Unread count — drives the indicator dot (0 hides it) */
  unreadCount?: number;
  onClick?: () => void;
  /** Inert by default — notifications are a deferred feature */
  disabled?: boolean;
  className?: string;
}

/**
 * Notifications bell — renders the icon and an unread dot badge.
 *
 * Inert (disabled) when no onClick is provided. Wire to a NotificationAdapter
 * via HeaderActions in @riai/canvas-shell to make it live:
 *   <NotificationBell unreadCount={adapter.unreadCount} onClick={adapter.toggle} />
 */
export const NotificationBell: React.FC<NotificationBellProps> = ({
  unreadCount = 0,
  onClick,
  disabled = !onClick,
  className,
}) => (
  <button
    type="button"
    aria-label="Notifications"
    className={['canvas-header-action-btn', className].filter(Boolean).join(' ')}
    style={{ position: 'relative' }}
    onClick={onClick}
    disabled={disabled}
  >
    <svg
      viewBox="0 0 24 24"
      fill="none"
      width={20}
      height={20}
      aria-hidden="true"
    >
      <path
        d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 7h18s-3 0-3-7"
        stroke="currentColor"
        strokeWidth="var(--size-header-icon-stroke)"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M13.73 21a2 2 0 0 1-3.46 0"
        stroke="currentColor"
        strokeWidth="var(--size-header-icon-stroke)"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
    {unreadCount > 0 && (
      <span
        className="canvas-header-badge-dot"
        aria-label={`${unreadCount} unread notifications`}
      />
    )}
  </button>
);
