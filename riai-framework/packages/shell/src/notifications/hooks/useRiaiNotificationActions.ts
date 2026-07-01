import { useState } from 'react';

import { downloadNotificationArtifact } from '../api/artifacts-api';
import { useNotificationConfig } from '../context/NotificationConfigContext';
import { useRiaiNotificationStore } from '../store/notificationStore';
import type { RiaiNotification } from '../types/riai-notifications';
import { handleNotificationInviteResponse } from '../utils/inviteResponse';

export interface RiaiNotificationActionsState {
  // Derived flags
  isUnread: boolean;
  hasTaskAction: boolean;
  hasExportAction: boolean;
  hasCollabInviteAction: boolean;
  showTaskButton: boolean;

  // Loading states
  isDownloading: boolean;
  isSubmittingInviteResponse: boolean;

  // Handlers
  handleGoToTask: () => Promise<void>;
  handleDownload: () => Promise<void>;
  handleInviteResponse: (action: 'accept' | 'decline') => Promise<void>;
  handleMarkAsRead: () => void;
  handleMarkAsUnread: () => void;
}

/**
 * Headless actions for a single notification.
 * Used by both RiaiNotificationItem and RiaiNotificationDetail — renderers own
 * only layout and click wiring.
 */
export function useRiaiNotificationActions(notification: RiaiNotification): RiaiNotificationActionsState {
  const config = useNotificationConfig();
  const markAsRead           = useRiaiNotificationStore((s) => s.markAsRead);
  const markAsUnread         = useRiaiNotificationStore((s) => s.markAsUnread);
  const closePanel           = useRiaiNotificationStore((s) => s.closePanel);
  const setInviteResponseToast = useRiaiNotificationStore((s) => s.setInviteResponseToast);
  const markInviteResponded  = useRiaiNotificationStore((s) => s.markInviteResponded);
  const respondedInviteIds   = useRiaiNotificationStore((s) => s.respondedInviteIds);

  const [isDownloading, setIsDownloading] = useState(false);
  const [isSubmittingInviteResponse, setIsSubmittingInviteResponse] = useState(false);

  const isUnread       = notification.status === 'unread';
  const hasTaskAction  = notification.type === 'task_assigned' && Boolean(notification.taskContext);
  const hasExportAction = notification.type === 'tool_completed' && Boolean(notification.exportContext);

  const keyDetails = notification.keyDetails ?? [];
  const kv = (label: string) =>
    keyDetails.find((d) => d.label.trim().toLowerCase() === label.trim().toLowerCase())?.value?.trim() ?? '';

  const collabInviteStepId =
    String(notification.raw?.step_id ?? '').trim() || kv('Step ID') || kv('Step') ||
    String(notification.relatedObject?.id ?? '').trim();
  const collabInviteCollabId =
    String(notification.raw?.collab_id ?? '').trim() || kv('Collaboration') || kv('Collab ID');
  const hasCollabInviteAction =
    notification.type === 'collaboration_invited' &&
    Boolean(collabInviteStepId && collabInviteCollabId) &&
    !respondedInviteIds.has(notification.id) &&
    Boolean(config.respondToCollabInvite);

  // "View Task" visible when the host provides a full handler OR chatId + navigateToTask.
  const showTaskButton =
    hasTaskAction &&
    (Boolean(config.handleViewTask) ||
      (Boolean(notification.taskContext?.chatId) && Boolean(config.navigateToTask)));

  const handleGoToTask = async () => {
    if (!notification.taskContext) return;
    try {
      if (config.handleViewTask) {
        await config.handleViewTask(notification.taskContext);
        return;
      }
      const chatId = (notification.taskContext.chatId ?? '').trim();
      if (chatId && config.navigateToTask) {
        if (isUnread) markAsRead(notification.id);
        closePanel();
        config.navigateToTask(chatId, {
          journeyIds: notification.taskContext.journeyId ? [notification.taskContext.journeyId] : [],
          stepId: notification.taskContext.stepId,
          taskId: notification.taskContext.taskId,
          stepDisplayName: notification.taskContext.stepName,
          projectId: notification.taskContext.projectId,
        });
      }
    } catch (error) {
      console.error('Failed to open task from notification:', error);
    }
  };

  const handleDownload = async () => {
    if (!notification.exportContext) return;
    const { artifactId, fileName, exportFormat, bucket, storageKey } = notification.exportContext;
    try {
      setIsDownloading(true);
      const format = exportFormat ?? 'pptx';
      await downloadNotificationArtifact({
        artifactId,
        fileName: fileName || `document.${format}`,
        exportFormat: format,
        bucket,
        storageKey,
        config,
      });
      if (isUnread) markAsRead(notification.id);
    } catch (error) {
      console.error('Failed to download document:', error);
    } finally {
      setIsDownloading(false);
    }
  };

  const handleInviteResponse = async (action: 'accept' | 'decline') => {
    if (!hasCollabInviteAction || !config.respondToCollabInvite) return;
    try {
      setIsSubmittingInviteResponse(true);
      await handleNotificationInviteResponse({
        action,
        hasCollabInviteAction,
        collabInviteStepId,
        collabInviteCollabId,
        notificationId: notification.id,
        isUnread,
        respondToCollabInvite: config.respondToCollabInvite.bind(config),
        setInviteResponseToast,
        markInviteResponded,
        markAsRead,
      });
    } finally {
      setIsSubmittingInviteResponse(false);
    }
  };

  const handleMarkAsRead = () => markAsRead(notification.id);
  const handleMarkAsUnread = () => markAsUnread(notification.id);

  return {
    isUnread, hasTaskAction, hasExportAction, hasCollabInviteAction, showTaskButton,
    isDownloading, isSubmittingInviteResponse,
    handleGoToTask, handleDownload, handleInviteResponse,
    handleMarkAsRead, handleMarkAsUnread,
  };
}
