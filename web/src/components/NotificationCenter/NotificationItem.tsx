import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';

import { downloadNotificationArtifact } from '../../api/artifacts-api';
import { useCreateChatSession, useRespondToCollabInvite, useUpdateWorklistTask } from '../../api/session-api';
import { ROUTE_PATHS } from '../../router/paths';
import { useConversationTitleByChatStore } from '../../stores/conversationTitleByChatStore';
import { useNotificationStore } from '../../stores/notificationStore';
import type { Notification } from '../../types/notifications';
import AppTooltip from '../AppTooltip';

import { handleNotificationInviteResponse } from './inviteResponse';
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
  const setInviteResponseToast = useNotificationStore((s) => s.setInviteResponseToast);
  const markInviteResponded = useNotificationStore((s) => s.markInviteResponded);
  const respondedInviteIds = useNotificationStore((s) => s.respondedInviteIds);
  // Hide/Delete: commented per design (menu shows only Mark as read/unread). Uncomment when needed.
  // const hideNotification = useNotificationStore((s) => s.hideNotification);
  // const deleteNotification = useNotificationStore((s) => s.deleteNotification);
  const navigate = useNavigate();
  const createChatSession = useCreateChatSession();
  const respondToCollabInvite = useRespondToCollabInvite();
  const patchWorklistTask = useUpdateWorklistTask();
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<{ top: number; right: number } | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isSubmittingInviteResponse, setIsSubmittingInviteResponse] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuPortalRef = useRef<HTMLDivElement>(null);

  const isUnread = notification.status === 'unread';
  const hasTaskAction = notification.type === 'task_assigned' && Boolean(notification.taskContext);
  const hasExportAction = notification.type === 'tool_completed' && Boolean(notification.exportContext);
  const hasTemplateAction = Boolean(notification.templateContext?.templateId);
  const sharedSessionPathMatch = String(notification.raw?.action_url ?? '').match(
    /\/playground\/([a-f0-9-]{36})(?:[/?#]|$)/i,
  );
  const sharedSessionChatId = sharedSessionPathMatch?.[1] ?? notification.relatedObject.id;
  const sharedSessionTitle = notification.keyDetails?.find(
    (detail) => detail.label.trim().toLowerCase() === 'session title',
  )?.value?.trim() || undefined;
  const hasSharedSessionAction =
    notification.type === 'session_shared' && Boolean(sharedSessionChatId);
  const relatedLabel = notification.relatedObject.projectName ?? notification.relatedObject.name;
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
  const hasSpecificAction = hasTaskAction || hasExportAction || hasTemplateAction || hasCollabInviteAction;
  const hasActionUrl = Boolean(actionUrl.startsWith('/')) && !hasSpecificAction;

  const handleNavigateActionUrl = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (isUnread) markAsRead(notification.id);
    closePanel();
    navigate(actionUrl);
  };

  const handleClick = () => {
    if (onSelect) {
      onSelect(notification.id);
    } else if (hasActionUrl) {
      handleNavigateActionUrl();
    } else if (isUnread) {
      markAsRead(notification.id);
    }
  };

  const handleGoToTask = async (e: React.MouseEvent) => {
    e.stopPropagation();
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

      if (isUnread) {
        markAsRead(notification.id);
      }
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
      setMenuOpen(false);
    } catch (error) {
      console.error('Failed to open task from notification:', error);
    }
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

  const handleDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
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

      if (isUnread) {
        markAsRead(notification.id);
      }
    } catch (error) {
      console.error('Failed to download document:', error);
    } finally {
      setIsDownloading(false);
    }
  };

  const handleViewTemplate = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isUnread) markAsRead(notification.id);
    closePanel();
    const approverNotifTypes = new Set([
      'template_approval_requested',
      'template_removal_requested',
    ]);
    if (approverNotifTypes.has(notification.type)) {
      navigate(`${ROUTE_PATHS.HOME}${ROUTE_PATHS.WORKLIST}?tab=approvals`);
    } else {
      navigate(`${ROUTE_PATHS.PROMPT_LIBRARY}?view=my&tab=journey`);
    }
  };

  const handleOpenSharedSession = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!sharedSessionChatId) return;
    if (isUnread) markAsRead(notification.id);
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

  const handleInviteResponse = async (e: React.MouseEvent, _action: 'accept' | 'decline') => {
    e.stopPropagation();
    if (!hasCollabInviteAction) return;

    try {
      setIsSubmittingInviteResponse(true);
      await handleNotificationInviteResponse({
        action: _action,
        hasCollabInviteAction,
        collabInviteStepId,
        collabInviteCollabId,
        notificationId: notification.id,
        isUnread,
        respondToCollabInvite,
        setInviteResponseToast,
        markInviteResponded,
        markAsRead,
        onSuccess: () => setMenuOpen(false),
      });
    } finally {
      setIsSubmittingInviteResponse(false);
    }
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
          className="notification-icon-badge relative flex h-8 w-8 flex-shrink-0 items-center justify-center bg-[var(--color-bg-muted)] text-[var(--color-icon-default)]"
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
          </div>
          <p className="notification-item-description text-notification-body text-[var(--color-text-secondary)] mt-2 mb-2">
            {notification.description.length > MAX_DESCRIPTION_LENGTH
              ? `${notification.description.slice(0, MAX_DESCRIPTION_LENGTH).trim()}…`
              : notification.description}
          </p>
          <span className="text-notification-caption text-[var(--color-text-tertiary)] flex items-center gap-1 min-w-0 truncate">
              <span className="shrink-0">{formatRelativeTime(notification.createdAt)}</span>
              {relatedLabel && (
                <>
                  <span className="shrink-0"> · </span>
                  <AppTooltip content={relatedLabel} multiline>
                    <span className="min-w-0 truncate">{relatedLabel}</span>
                  </AppTooltip>
                </>
              )}
            </span>
            
        </div>
      </div>
      {/* Right column: 3-dots at top, action button at bottom — both share the same right edge */}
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
              </div>,
              document.body
            )}
        </div>
        {hasTaskAction && (
          <button
            type="button"
            onClick={handleGoToTask}
            className="notification-view-task-btn text-notification-caption font-medium px-2 py-1"
          >
            View Task <span className="notification-view-task-arrow" aria-hidden>→</span>
          </button>
        )}
        {hasExportAction && (
          <button
            type="button"
            onClick={handleDownload}
            disabled={isDownloading}
            className="notification-download-btn text-notification-caption font-medium px-2 py-1 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isDownloading ? 'Downloading…' : 'Download'} <span className="notification-download-arrow" aria-hidden>↓</span>
          </button>
        )}
        {hasTemplateAction && (
          <button
            type="button"
            onClick={handleViewTemplate}
            className="notification-view-task-btn text-notification-caption font-medium px-2 py-1"
          >
            View Template <span aria-hidden>→</span>
          </button>
        )}
        {hasSharedSessionAction && (
          <button
            type="button"
            onClick={handleOpenSharedSession}
            className="notification-view-task-btn text-notification-caption font-medium px-2 py-1"
          >
            Open Link <span aria-hidden>→</span>
          </button>
        )}
        {hasCollabInviteAction && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={(e) => handleInviteResponse(e, 'accept')}
              disabled={isSubmittingInviteResponse}
              className="notification-view-task-btn text-notification-caption font-medium px-2 py-1 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmittingInviteResponse ? 'Processing…' : 'Accept'}
            </button>
            <button
              type="button"
              onClick={(e) => handleInviteResponse(e, 'decline')}
              disabled={isSubmittingInviteResponse}
              className="notification-view-task-btn text-notification-caption font-medium px-2 py-1 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmittingInviteResponse ? 'Processing…' : 'Decline'}
            </button>
          </div>
        )}
        {hasActionUrl && (
          <button
            type="button"
            onClick={handleNavigateActionUrl}
            className="notification-view-task-btn text-notification-caption font-medium px-2 py-1"
          >
            View <span aria-hidden>→</span>
          </button>
        )}
      </div>
    </div>
  );
}
