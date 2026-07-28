import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let allowedActions = new Set<string>();
const inviteCollaboratorsMock = vi.fn();
const setInviteResponseToastMock = vi.fn();

vi.mock('../hooks/useWorkspaceAllowedActions', () => ({
  useWorkspaceAllowedActions: () => allowedActions,
}));

vi.mock('../auth/hooks/useAuth', () => ({
  useAuth: () => ({
    user: {
      id: 'current-user',
      email: 'current.user@example.com',
      name: 'Current User',
    },
  }),
}));

vi.mock('../stores/notificationStore', () => ({
  useNotificationStore: (selector: (state: { setInviteResponseToast: typeof setInviteResponseToastMock }) => unknown) =>
    selector({
      setInviteResponseToast: setInviteResponseToastMock,
    }),
}));

vi.mock('../api/session-api', () => ({
  useInviteStepCollaborators: () => inviteCollaboratorsMock,
}));

import InviteTeamDropdown from './InviteTeamDropdown';

describe('InviteTeamDropdown permission gating', () => {
  beforeEach(() => {
    allowedActions = new Set<string>();
    inviteCollaboratorsMock.mockReset();
    setInviteResponseToastMock.mockReset();
    inviteCollaboratorsMock.mockResolvedValue(undefined);
  });

  const triggerRef = {
    current: document.createElement('button'),
  } as React.RefObject<HTMLButtonElement>;

  it('keeps send invite disabled without manage chat members permission', async () => {
    render(
      <InviteTeamDropdown
        isOpen
        onClose={() => {}}
        triggerRef={triggerRef}
        stepId="step-1"
        collaborators={[
          { user_id: 'current-user', name: 'Current User' },
          { user_id: 'member-1', name: 'Member One', collab_status: 'invited' },
        ]}
      />,
    );

    fireEvent.click(screen.getByLabelText(/member one/i));

    const sendButton = screen.getByRole('button', { name: /send invite/i });
    expect(sendButton).toBeDisabled();

    fireEvent.click(sendButton);
    expect(inviteCollaboratorsMock).not.toHaveBeenCalled();
  });

  it('sends invite when permission is present', async () => {
    allowedActions = new Set(['can_manage_chat_members']);

    render(
      <InviteTeamDropdown
        isOpen
        onClose={() => {}}
        triggerRef={triggerRef}
        stepId="step-1"
        collaborators={[
          { user_id: 'current-user', name: 'Current User' },
          { user_id: 'member-1', name: 'Member One', collab_status: 'invited' },
        ]}
      />,
    );

    fireEvent.click(screen.getByLabelText(/member one/i));
    fireEvent.click(screen.getByRole('button', { name: /send invite/i }));

    await waitFor(() => {
      expect(inviteCollaboratorsMock).toHaveBeenCalledWith('step-1', [
        { user_id: 'member-1', collab_role: 'viewer' },
      ]);
    });
  });
});
