import type { CollabInviteDecisionRequest, CollabInviteDecisionResponse } from '../../api/session-api';
import type { NotificationToast } from '../../stores/notificationStore';

type InviteAction = CollabInviteDecisionRequest['response'];

type SetInviteResponseToast = (toast: NotificationToast | null) => void;
type RespondToCollabInvite = (
  stepId: string,
  collabId: string,
  responseValue: InviteAction,
) => Promise<CollabInviteDecisionResponse>;

interface HandleNotificationInviteResponseArgs {
  action: InviteAction;
  hasCollabInviteAction: boolean;
  collabInviteStepId: string;
  collabInviteCollabId: string;
  notificationId: string;
  isUnread: boolean;
  respondToCollabInvite: RespondToCollabInvite;
  setInviteResponseToast: SetInviteResponseToast;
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
          `Unexpected collaboration invite status returned from the API: ${response.collab_status || 'unknown'}.`,
      );
    }

    setInviteResponseToast({
      title: action === 'accept' ? 'Invitation accepted' : 'Invitation declined',
      message: responseMessage,
      variant: 'success',
    });
    markInviteResponded(notificationId);
    if (isUnread) {
      markAsRead(notificationId);
    }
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
