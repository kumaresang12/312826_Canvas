import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { downloadNotificationArtifact } from '../../api/artifacts-api';
import { useCreateChatSession, useRespondToCollabInvite, useUpdateWorklistTask } from '../../api/session-api';
import { ROUTE_PATHS } from '../../router/paths';
import { useConversationTitleByChatStore } from '../../stores/conversationTitleByChatStore';
import { useNotificationStore } from '../../stores/notificationStore';
import type { Notification } from '../../types/notifications';
import AppTooltip from '../AppTooltip';

import { handleNotificationInviteResponse } from './inviteResponse';
import { formatNotificationKeyDetailValue } from './notificationDetailDisplay';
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
  const setInviteResponseToast = useNotificationStore((s) => s.setInviteResponseToast);
  const markInviteResponded = useNotificationStore((s) => s.markInviteResponded);
  const respondedInviteIds = useNotificationStore((s) => s.respondedInviteIds);
  const navigate = useNavigate();
  const createChatSession = useCreateChatSession();
  const respondToCollabInvite = useRespondToCollabInvite();
  const patchWorklistTask = useUpdateWorklistTask();
  const [isSubmittingInviteResponse, setIsSubmittingInviteResponse] = useState(false);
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
  const hasExportAction = notification.type === 'tool_completed' && Boolean(notification.exportContext);
  const sharedSessionPathMatch = String(notification.raw?.action_url ?? '').match(
    /\/playground\/([a-f0-9-]{36})(?:[/?#]|$)/i,
  );
  const sharedSessionChatId = sharedSessionPathMatch?.[1] ?? notification.relatedObject.id;
  const sharedSessionTitle = notification.keyDetails?.find(
    (detail) => detail.label.trim().toLowerCase() === 'session title',
  )?.value?.trim() || undefined;
  const hasSharedSessionAction =
    notification.type === 'session_shared' && Boolean(sharedSessionChatId);
  const detailBody = notification.detailBody?.trim();
  const keyDetails = notification.keyDetails ?? [];
  const keyDetailValue = (label: string): string => {
    const target = label.trim().toLowerCase();
    return keyDetails.find((detail) => detail.label.trim().toLowerCase() === target)?.value?.trim() ?? '';
  };
  const collabInviteStepId =
    String(notification.raw?.step_id ?? '').trim() ||
    keyDetailValue('Step ID') ||
    keyDetailValue('Step') ||
    String(notification.relatedObject?.id ?? '').trim();
  const collabInviteCollabId =
    String(notification.raw?.collab_id ?? '').trim() ||
    keyDetailValue('Collaboration') ||
    keyDetailValue('Collab ID');
  const hasCollabInviteAction =
    notification.type === 'collaboration_invited' &&
    Boolean(collabInviteStepId && collabInviteCollabId) &&
    !respondedInviteIds.has(notification.id);
  const actionUrl = String(notification.raw?.action_url ?? '').trim();
  const hasTemplateAction = Boolean(notification.templateContext?.templateId);
  const hasSpecificAction = hasTaskAction || hasExportAction || hasTemplateAction || hasCollabInviteAction;
  const hasActionUrl = Boolean(actionUrl.startsWith('/')) && !hasSpecificAction;

  const handleNavigateActionUrl = () => {
    if (notification.status === 'unread') markAsRead(notification.id);
    closePanel();
    navigate(actionUrl);
  };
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
      navigate(ROUTE_PATHS.PLAYGROUND, {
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
    const { artifactId, fileName, exportFormat, bucket, storageKey } = notification.exportContext;

    try {
      setIsDownloading(true);
      const format = exportFormat ?? 'pptx';
      const downloadFileName = fileName || `document.${format}`;

      await downloadNotificationArtifact({
        artifactId,
        fileName: downloadFileName,
        exportFormat: format,
        bucket,
        storageKey,
      });

      if (notification.status === 'unread') {
        markAsRead(notification.id);
      }
    } catch (error) {
      console.error('Failed to download document:', error);
    } finally {
      setIsDownloading(false);
    }
  };

  const handleOpenSharedSession = () => {
    if (!sharedSessionChatId) return;
    if (notification.status === 'unread') markAsRead(notification.id);
    if (sharedSessionTitle) {
      useConversationTitleByChatStore.getState().setTitleForChat(
        sharedSessionChatId,
        sharedSessionTitle,
      );
    }
    closePanel();
    navigate(ROUTE_PATHS.PLAYGROUND, {
      state: {
        sessionId: sharedSessionChatId,
        conversationTitle: sharedSessionTitle,
      },
    });
  };

  const handleInviteResponse = async (_action: 'accept' | 'decline') => {
    if (!hasCollabInviteAction) return;

    try {
      setIsSubmittingInviteResponse(true);
      await handleNotificationInviteResponse({
        action: _action,
        hasCollabInviteAction,
        collabInviteStepId,
        collabInviteCollabId,
        notificationId: notification.id,
        isUnread: notification.status === 'unread',
        respondToCollabInvite,
        setInviteResponseToast,
        markInviteResponded,
        markAsRead,
        onSuccess: closePanel,
      });
    } finally {
      setIsSubmittingInviteResponse(false);
    }
  };

  return (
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
        <div className="mt-4 flex min-w-0 items-center justify-between gap-3">
          <span className="flex min-w-0 items-center gap-1 text-notification-caption text-[var(--color-text-tertiary)]">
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
          </span>
          {hasTaskAction && (
            <button
              type="button"
              onClick={handleViewTask}
              className="notification-view-task-btn shrink-0 px-2 py-1 text-notification-caption font-medium hover:underline"
            >
              View Task <span className="notification-view-task-arrow" aria-hidden>→</span>
            </button>
          )}
          {hasExportAction && (
            <button
              type="button"
              onClick={handleDownload}
              disabled={isDownloading}
              className="notification-download-btn shrink-0 px-2 py-1 text-notification-caption font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isDownloading ? 'Downloading…' : 'Download'} <span className="notification-download-arrow" aria-hidden>↓</span>
            </button>
          )}
          {hasSharedSessionAction && (
            <button
              type="button"
              onClick={handleOpenSharedSession}
              className="notification-view-task-btn shrink-0 px-2 py-1 text-notification-caption font-medium hover:underline"
            >
              Open Link <span className="notification-view-task-arrow" aria-hidden>→</span>
            </button>
          )}
          {hasCollabInviteAction && (
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => handleInviteResponse('accept')}
                disabled={isSubmittingInviteResponse}
                className="notification-view-task-btn shrink-0 px-2 py-1 text-notification-caption font-medium hover:underline disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmittingInviteResponse ? 'Processing…' : 'Accept'}
              </button>
              <button
                type="button"
                onClick={() => handleInviteResponse('decline')}
                disabled={isSubmittingInviteResponse}
                className="notification-view-task-btn shrink-0 px-2 py-1 text-notification-caption font-medium hover:underline disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmittingInviteResponse ? 'Processing…' : 'Decline'}
              </button>
            </div>
          )}
          {hasActionUrl && (
            <button
              type="button"
              onClick={handleNavigateActionUrl}
              className="notification-view-task-btn shrink-0 px-2 py-1 text-notification-caption font-medium hover:underline"
            >
              View <span aria-hidden>→</span>
            </button>
          )}
        </div>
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
                    {detail.label}: {formatNotificationKeyDetailValue(detail.label, detail.value)}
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
