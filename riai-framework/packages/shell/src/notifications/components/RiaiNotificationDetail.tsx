import { useRiaiNotificationActions } from '../hooks/useRiaiNotificationActions';
import type { RiaiNotification } from '../types/riai-notifications';
import { formatNotificationKeyDetailValue } from '../utils/notificationDetailDisplay';

import { NotificationIcon } from './notificationIcons';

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

function isTechnicalIdLabel(label: string): boolean {
  return /\bid\b/i.test(label.trim());
}

interface RiaiNotificationDetailProps {
  notification: RiaiNotification | null;
}

export function RiaiNotificationDetail({ notification }: RiaiNotificationDetailProps) {
  // actions hook is called unconditionally; guards below prevent usage when notification is null
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const actions = useRiaiNotificationActions(notification ?? EMPTY_NOTIFICATION);

  if (!notification) {
    return (
      <div className="flex flex-1 items-center justify-center p-8 text-[var(--color-text-tertiary)] text-notification-body">
        Select a notification to view details
      </div>
    );
  }

  const relatedLabel = notification.relatedObject.projectName ?? notification.relatedObject.name;
  const detailBody = notification.detailBody?.trim();
  const keyDetails = notification.keyDetails ?? [];
  const visibleKeyDetails = keyDetails.filter((d) => !isTechnicalIdLabel(d.label));

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      {/* Header */}
      <div className="flex w-full min-w-0 shrink-0 items-start gap-3 border-b border-[var(--color-border-default)] px-6 py-5">
        <span className="notification-icon-badge flex h-10 w-10 flex-shrink-0 items-center justify-center rounded bg-[var(--color-bg-muted)] text-[var(--color-icon-default)]">
          <NotificationIcon iconKey={notification.icon} size={24} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-notification-title font-semibold leading-snug text-[var(--color-text-primary)]">
            {notification.title}
          </h3>
        </div>
      </div>

      {/* Body */}
      <div className="min-w-0 shrink-0 border-b border-[var(--color-border-default)] px-6 py-5">
        <p className="text-notification-body text-[var(--color-text-secondary)]">{notification.description}</p>
        {detailBody && (
          <p className="mt-3 text-notification-body text-[var(--color-text-secondary)]">{detailBody}</p>
        )}
        <div className="mt-4 flex min-w-0 items-center justify-between gap-3">
          <span className="flex min-w-0 items-center gap-1 text-notification-caption text-[var(--color-text-tertiary)]">
            <span className="shrink-0">{formatRelativeTime(notification.createdAt)}</span>
            {relatedLabel && (
              <>
                <span className="shrink-0"> · </span>
                <span className="min-w-0 truncate" title={relatedLabel}>{relatedLabel}</span>
              </>
            )}
          </span>
          {actions.showTaskButton && (
            <button type="button" onClick={() => void actions.handleGoToTask()}
              className="notification-view-task-btn shrink-0 px-2 py-1 text-notification-caption font-medium hover:underline">
              View Task <span aria-hidden>→</span>
            </button>
          )}
          {actions.hasExportAction && (
            <button type="button" onClick={() => void actions.handleDownload()}
              disabled={actions.isDownloading}
              className="notification-download-btn shrink-0 px-2 py-1 text-notification-caption font-medium disabled:opacity-50 disabled:cursor-not-allowed">
              {actions.isDownloading ? 'Downloading…' : 'Download'} <span aria-hidden>↓</span>
            </button>
          )}
          {actions.hasCollabInviteAction && (
            <div className="flex shrink-0 items-center gap-2">
              <button type="button" onClick={() => void actions.handleInviteResponse('accept')}
                disabled={actions.isSubmittingInviteResponse}
                className="notification-view-task-btn shrink-0 px-2 py-1 text-notification-caption font-medium hover:underline disabled:opacity-50 disabled:cursor-not-allowed">
                {actions.isSubmittingInviteResponse ? 'Processing…' : 'Accept'}
              </button>
              <button type="button" onClick={() => void actions.handleInviteResponse('decline')}
                disabled={actions.isSubmittingInviteResponse}
                className="notification-view-task-btn shrink-0 px-2 py-1 text-notification-caption font-medium hover:underline disabled:opacity-50 disabled:cursor-not-allowed">
                {actions.isSubmittingInviteResponse ? 'Processing…' : 'Decline'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Key details */}
      {(visibleKeyDetails.length > 0 || notification.taskContext) && (
        <div className="min-w-0 flex-1 px-6 py-5">
          <h4 className="mb-2 text-notification-body font-semibold text-[var(--color-text-primary)]">Key details</h4>
          <ul className="list-inside list-disc space-y-1 text-notification-body text-[var(--color-text-secondary)]">
            {visibleKeyDetails.length > 0
              ? visibleKeyDetails.map((d, i) => (
                  <li key={`${d.label}-${i}`}>{d.label}: {formatNotificationKeyDetailValue(d.label, d.value)}</li>
                ))
              : (
                  <>
                    {notification.taskContext?.stepName && <li>Step: {notification.taskContext.stepName}</li>}
                    {notification.taskContext?.projectName && <li>Project: {notification.taskContext.projectName}</li>}
                  </>
                )}
          </ul>
        </div>
      )}
    </div>
  );
}

// Stable empty notification so the hook call is always unconditional (avoids hook-order violations).
const EMPTY_NOTIFICATION: RiaiNotification = {
  id: '', type: 'task_assigned', title: '', description: '', createdAt: 0,
  priority: 'Low', status: 'read',
  relatedObject: { kind: 'project', id: '', name: '' },
  projectId: '',
};
