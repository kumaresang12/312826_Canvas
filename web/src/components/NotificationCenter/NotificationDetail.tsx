import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { exportAndDownloadArtifact } from '../../api/artifacts-api';
import { useCreateChatSession, useUpdateWorklistTask } from '../../api/session-api';
import { ROUTE_PATHS } from '../../router/routes';
import { useNotificationStore } from '../../stores/notificationStore';
import type { Notification } from '../../types/notifications';
import AppTooltip from '../AppTooltip';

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

function isTechnicalIdDetailLabel(label: string): boolean {
  return /\bid\b/i.test(label.trim());
}

interface NotificationDetailProps {
  notification: Notification | null;
}

export function NotificationDetail({ notification }: NotificationDetailProps) {
  const closePanel = useNotificationStore((s) => s.closePanel);
  const markAsRead = useNotificationStore((s) => s.markAsRead);
  const navigate = useNavigate();
  const createChatSession = useCreateChatSession();
  const patchWorklistTask = useUpdateWorklistTask();
  const [isDownloading, setIsDownloading] = useState(false);

  if (!notification) {
    return (
      <div className="flex flex-1 items-center justify-center p-8 text-[var(--color-text-tertiary)] text-notification-body">
        Select a notification to view details
      </div>
    );
  }

  const relatedLabel = notification.relatedObject.projectName ?? notification.relatedObject.name;
  const hasTaskAction = notification.type === 'task_assigned' && Boolean(notification.taskContext);
  const hasExportAction = notification.type === 'document_ready_for_download' && Boolean(notification.exportContext);
  const detailBody = notification.detailBody?.trim();
  const keyDetails = notification.keyDetails ?? [];
  const visibleKeyDetails = keyDetails.filter((detail) => !isTechnicalIdDetailLabel(detail.label));
  const hasKeyDetails = visibleKeyDetails.length > 0;

  const handleViewTask = async () => {
    if (!notification.taskContext) return;
    const { projectId, chatId: existingChatId, projectName, journeyId, stepId, stepName, taskId } = notification.taskContext;

    try {
      let chatId = (existingChatId ?? '').trim();
      if (!chatId) {
        const chatResp = await createChatSession({
          project_id: projectId,
          journey_ids: journeyId ? [journeyId] : [],
          created_from: 'worklist',
        });
        chatId = ((chatResp as { chat_id?: string })?.chat_id ?? '').trim();
        if (!chatId) {
          throw new Error('Missing chat_id from create chat response');
        }
        if (taskId) {
          await patchWorklistTask(taskId, { chat_id: chatId });
        }
      }

      if (notification.status === 'unread') markAsRead(notification.id);
      closePanel();
      navigate(`${ROUTE_PATHS.PLAYGROUND}/${chatId}`, {
        state: {
          sessionId: chatId,
          conversationTitle: projectName ?? notification.relatedObject?.name,
          journey_ids: journeyId ? [journeyId] : [],
          project_id: projectId,
          projectId,
          task_id: taskId,
          step_id: stepId,
          step_name: stepName,
          isViewTask: true,
        },
      });
    } catch (error) {
      console.error('Failed to open task from notification detail:', error);
    }
  };

  const handleDownload = async () => {
    if (!notification.exportContext) return;
    const { artifactId, fileName, exportFormat } = notification.exportContext;

    try {
      setIsDownloading(true);
      const format = exportFormat ?? 'json';
      const downloadFileName = fileName || `document.${format}`;

      await exportAndDownloadArtifact(
        artifactId,
        downloadFileName,
        {
          format: format as 'json' | 'ppt' | 'pdf' | 'docx',
          options: {
            watermark: true,
            include_metadata: true,
          },
        }
      );

      if (notification.status === 'unread') {
        markAsRead(notification.id);
      }
    } catch (error) {
      console.error('Failed to download document:', error);
    } finally {
      setIsDownloading(false);
    }
  };
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      {/* Header block: icon + title row (Figma / list alignment) */}
      <div className="flex w-full min-w-0 shrink-0 items-start gap-3 border-b border-[var(--color-border-default)] px-6 py-5">
        <span
          className="notification-icon-badge flex h-10 w-10 flex-shrink-0 items-center justify-center rounded bg-[var(--color-bg-muted)] text-[var(--color-icon-default)]"
        >
          <NotificationIcon iconKey={notification.icon} width={24} height={24} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-notification-title font-semibold leading-snug text-[var(--color-text-primary)]">
              {notification.title}
            </h3>
          </div>
        </div>
      </div>

      {/* Body: description, then metadata line, then View Task on its own row (matches list cards) */}
      <div className="min-w-0 shrink-0 border-b border-[var(--color-border-default)] px-6 py-5">
        <p className="text-notification-body text-[var(--color-text-secondary)]">
          {notification.description}
        </p>
        {detailBody && (
          <p className="mt-3 text-notification-body text-[var(--color-text-secondary)]">
            {detailBody}
          </p>
        )}
        <div className="mt-4 flex min-w-0 items-center gap-1 text-notification-caption text-[var(--color-text-tertiary)]">
          <span className="shrink-0">{formatRelativeTime(notification.createdAt)}</span>
          {relatedLabel && (
            <>
              <span className="shrink-0"> · </span>
              <AppTooltip content={relatedLabel} multiline>
                <span className="min-w-0 truncate">
                  {relatedLabel}
                </span>
              </AppTooltip>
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
              View <span className="notification-view-task-arrow" aria-hidden>→</span>
            </button>
          </div>
        )}
        {hasExportAction && (
          <div className="mt-2 flex w-full justify-end">
            <button
              type="button"
              onClick={handleDownload}
              disabled={isDownloading}
              className="notification-download-btn px-2 py-1 text-notification-caption font-medium hover:underline disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isDownloading ? 'Downloading…' : 'Download Now'} <span className="notification-download-arrow" aria-hidden>↓</span>
            </button>
          </div>
        )}
      </div>

      {(hasKeyDetails || notification.taskContext) && (
        <div className="min-w-0 flex-1 px-6 py-5">
          <h4 className="mb-2 text-notification-body font-semibold text-[var(--color-text-primary)]">
            Key details
          </h4>
          <ul className="list-inside list-disc space-y-1 text-notification-body text-[var(--color-text-secondary)]">
            {hasKeyDetails
              ? visibleKeyDetails.map((detail, idx) => (
                  <li key={`${detail.label}-${detail.value}-${idx}`}>
                    {detail.label}: {detail.value}
                  </li>
                ))
              : (
                  <>
                    {notification.taskContext?.stepName && (
                      <li>Step: {notification.taskContext.stepName}</li>
                    )}
                    {notification.taskContext?.projectName && (
                      <li>Project: {notification.taskContext.projectName}</li>
                    )}
                  </>
                )}
          </ul>
        </div>
      )}
    </div>
  );
}
