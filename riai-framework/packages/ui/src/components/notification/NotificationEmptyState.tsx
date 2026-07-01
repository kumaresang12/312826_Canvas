import React from 'react';

export interface NotificationEmptyStateProps {
  message?: string;
  className?: string;
}

/** Generic empty state for the notification panel list. */
export const NotificationEmptyState: React.FC<NotificationEmptyStateProps> = ({
  message = 'No notifications',
  className,
}) => (
  <div
    className={['canvas-notification-empty', className].filter(Boolean).join(' ')}
    style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '40px 24px',
      gap: '8px',
      color: 'var(--color-text-tertiary)',
      textAlign: 'center',
    }}
  >
    {/* Bell outline — neutral, no fill */}
    <svg width={32} height={32} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 7h18s-3 0-3-7"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={0.4}
      />
      <path
        d="M13.73 21a2 2 0 0 1-3.46 0"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={0.4}
      />
    </svg>
    <span style={{ fontSize: 'var(--text-sm, 13px)' }}>{message}</span>
  </div>
);
