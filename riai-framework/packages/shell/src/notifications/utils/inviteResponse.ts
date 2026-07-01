/** Inline types matching the session-api collab invite shapes (avoids a web/ import). */
type InviteAction = 'accept' | 'decline';

interface CollabInviteDecisionResponse {
  collab_status: string;
  message?: string;
}

export interface NotificationToast {
  title: string;
  message: string;
  variant: 'success' | 'error';
}

interface HandleNotificationInviteResponseArgs {
  action: InviteAction;
  hasCollabInviteAction: boolean;
  collabInviteStepId: string;
  collabInviteCollabId: string;
  notificationId: string;
  isUnread: boolean;
  respondToCollabInvite: (
    stepId: string,
    collabId: string,
    response: InviteAction,
  ) => Promise<CollabInviteDecisionResponse>;
  setInviteResponseToast: (toast: NotificationToast | null) => void;
  markInviteResponded: (notificationId: string) => void;
  markAsRead: (notificationId: string) => void;
  onSuccess?: () => void;
}

const EXPECTED_STATUS_BY_ACTION: Record<InviteAction, string> = {
  accept: 'accepted',
  decline: 'declined',
};

export async function handleNotificationInviteResponse({
  action,
  hasCollabInviteAction,
  collabInviteStepId,
  collabInviteCollabId,
  notificationId,
  isUnread,
  respondToCollabInvite,
  setInviteResponseToast,
  markInviteResponded,
  markAsRead,
  onSuccess,
}: HandleNotificationInviteResponseArgs): Promise<void> {
  if (!hasCollabInviteAction) return;

  try {
    const response = await respondToCollabInvite(collabInviteStepId, collabInviteCollabId, action);
    const expectedStatus = EXPECTED_STATUS_BY_ACTION[action];
    const actualStatus = String(response.collab_status ?? '').trim().toLowerCase();
    const responseMessage = response.message?.trim() ?? '';

    if (actualStatus !== expectedStatus) {
      throw new Error(
        responseMessage ||
          `Unexpected collab invite status from API: ${response.collab_status || 'unknown'}.`,
      );
    }

    setInviteResponseToast({
      title: action === 'accept' ? 'Invitation accepted' : 'Invitation declined',
      message: responseMessage,
      variant: 'success',
    });
    markInviteResponded(notificationId);
    if (isUnread) markAsRead(notificationId);
    onSuccess?.();
  } catch (error) {
    setInviteResponseToast({
      title: action === 'accept' ? 'Failed to accept invitation' : 'Failed to decline invitation',
      message: error instanceof Error && error.message.trim() ? error.message : 'Please try again.',
      variant: 'error',
    });
    console.error('Failed to respond to collaboration invite:', error);
  }
}
