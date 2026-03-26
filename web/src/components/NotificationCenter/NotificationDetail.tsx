import { useNavigate } from 'react-router-dom';

import { ROUTE_PATHS } from '../../router/routes';
import { useNotificationStore } from '../../stores/notificationStore';
import type { Notification } from '../../types/notifications';

import { NotificationIcon } from './notificationIcons';

const priorityTagClasses: Record<string, string> = {
  High: 'bg-[var(--color-notification-priority-high-bg)] text-[var(--color-notification-priority-high-text)]',
  Medium: 'bg-[var(--color-notification-priority-medium-bg)] text-[var(--color-notification-priority-medium-text)]',
  Low: 'bg-[var(--color-notification-priority-low-bg)] text-[var(--color-notification-priority-low-text)]',
};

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

interface NotificationDetailProps {
  notification: Notification | null;
}

export function NotificationDetail({ notification }: NotificationDetailProps) {
  const closePanel = useNotificationStore((s) => s.closePanel);
  const markAsRead = useNotificationStore((s) => s.markAsRead);
  const navigate = useNavigate();

  if (!notification) {
    return (
      <div className="flex flex-1 items-center justify-center p-8 text-[var(--color-text-tertiary)] text-notification-body">
        Select a notification to view details
      </div>
    );
  }

  const relatedLabel = notification.relatedObject.projectName ?? notification.relatedObject.name;
  const hasTaskAction = Boolean(notification.taskContext);

  const handleViewTask = () => {
    if (!notification.taskContext) return;
    if (notification.status === 'unread') markAsRead(notification.id);
    closePanel();
    const { projectId, projectName, journeyId, stepId } = notification.taskContext;
    navigate(`${ROUTE_PATHS.PLAYGROUND}/${projectId}`, {
      state: {
        sessionId: projectId,
        conversationTitle: projectName ?? notification.relatedObject?.name,
        journey_ids: journeyId ? [journeyId] : [],
        project_id: projectId,
        projectId,
        stepId,
      },
    });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      {/* Header block: icon + title row (Figma / list alignment) */}
      <div className="flex w-full min-w-0 shrink-0 items-start gap-3 border-b border-[var(--color-border-default)] px-6 py-5">
        <span
          className={`notification-icon-badge flex h-10 w-10 flex-shrink-0 items-center justify-center rounded ${priorityTagClasses[notification.priority] ?? 'bg-[var(--color-bg-muted)] text-[var(--color-icon-default)]'}`}
        >
          <NotificationIcon iconKey={notification.icon} width={24} height={24} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-notification-title font-semibold leading-snug text-[var(--color-text-primary)]">
              {notification.title}
            </h3>
            <span
              className={`notification-priority-tag flex-shrink-0 rounded px-2 py-1 text-notification-caption font-medium ${priorityTagClasses[notification.priority] ?? 'bg-[var(--color-bg-muted)] text-[var(--color-text-secondary)]'}`}
            >
              {notification.priority}
            </span>
          </div>
        </div>
      </div>

      {/* Body: description, then metadata line, then View Task on its own row (matches list cards) */}
      <div className="min-w-0 shrink-0 border-b border-[var(--color-border-default)] px-6 py-5">
        <p className="text-notification-body text-[var(--color-text-secondary)]">
          {notification.description}
        </p>
        <div className="mt-4 flex min-w-0 items-center gap-1 text-notification-caption text-[var(--color-text-tertiary)]">
          <span className="shrink-0">{formatRelativeTime(notification.createdAt)}</span>
          {relatedLabel && (
            <>
              <span className="shrink-0"> · </span>
              <span className="min-w-0 truncate" title={relatedLabel}>
                {relatedLabel}
              </span>
            </>
          )}
        </div>
        {hasTaskAction && (
          <div className="mt-2 flex w-full justify-end">
            <button
              type="button"
              onClick={handleViewTask}
              className="notification-view-task-btn px-2 py-1 text-notification-caption font-medium hover:underline"
            >
              View Task <span className="notification-view-task-arrow" aria-hidden>→</span>
            </button>
          </div>
        )}
      </div>

      {notification.taskContext && (
        <div className="min-w-0 flex-1 px-6 py-5">
          <h4 className="mb-2 text-notification-body font-semibold text-[var(--color-text-primary)]">
            Key details
          </h4>
          <ul className="list-inside list-disc space-y-1 text-notification-body text-[var(--color-text-secondary)]">
            {notification.taskContext.stepName && (
              <li>Step: {notification.taskContext.stepName}</li>
            )}
            {notification.taskContext.projectName && (
              <li>Project: {notification.taskContext.projectName}</li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
