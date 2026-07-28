import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  useInviteStepCollaborators,
} from '../api/session-api';
import { useAuth } from '../auth/hooks/useAuth';
import { useWorkspaceAllowedActions } from '../hooks/useWorkspaceAllowedActions';
import { useNotificationStore } from '../stores/notificationStore';
import { ACTION_NAMES } from '../workspace/actionScopeMapping';
import '../styles/InviteTeamDropdown.scss';

type Collaborator = {
  user_id?: string;
  name?: string;
  user_name?: string;
  email?: string;
  user_email?: string;
  collab_status?: string;
  [key: string]: unknown;
};

const ACCEPTED_COLLAB_STATUS = 'accepted';
const isAccepted = (status: string | undefined) =>
  status?.toLowerCase() === ACCEPTED_COLLAB_STATUS;

interface InviteTeamDropdownProps {
  collaborators?: Array<Record<string, unknown>>;
  isOpen: boolean;
  onClose: () => void;
  triggerRef: React.RefObject<HTMLButtonElement>;
  isLoading?: boolean;
  stepId?: string;
  onInviteSent?: () => void;
}

const InviteTeamDropdown: React.FC<InviteTeamDropdownProps> = ({
  collaborators = [],
  isOpen,
  onClose,
  triggerRef,
  isLoading = false,
  stepId,
  onInviteSent,
}) => {
  const { user: currentUser } = useAuth();
  const workspaceAllowedActions = useWorkspaceAllowedActions();
  const canManageChatMembers = workspaceAllowedActions.has(
    ACTION_NAMES.CAN_MANAGE_CHAT_MEMBERS,
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<Set<string>>(new Set());
  const [isSending, setIsSending] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const inviteStepCollaborators = useInviteStepCollaborators();
  const setInviteResponseToast = useNotificationStore((s) => s.setInviteResponseToast);

  React.useEffect(() => {
    if (isOpen) {
      setSelectedMembers(new Set());
    }
  }, [isOpen]);

  const filteredTeamMembers = useMemo(() => {
    if (!currentUser) return collaborators;
    return collaborators.filter((member) => {
      const collab = member as Collaborator;
      return String(collab.user_id || '') !== currentUser.id;
    });
  }, [collaborators, currentUser]);

  const filteredMembers = useMemo(() => {
    if (!searchQuery.trim()) {
      return filteredTeamMembers;
    }

    const query = searchQuery.toLowerCase();
    return filteredTeamMembers.filter((member) => {
      const collab = member as Collaborator;
      const name = String(collab.name || collab.user_name || collab.user_id || '').toLowerCase();
      const email = String(collab.email || collab.user_email || '').toLowerCase();
      return name.includes(query) || email.includes(query);
    });
  }, [searchQuery, filteredTeamMembers]);

  const handleToggleMember = useCallback((memberId: string, locked: boolean = false) => {
    if (locked) return;
    setSelectedMembers((prev) => {
      const next = new Set(prev);
      if (next.has(memberId)) {
        next.delete(memberId);
      } else {
        next.add(memberId);
      }
      return next;
    });
  }, []);

  const selectableMemberIds = useMemo(() => {
    return filteredMembers
      .filter((m) => !isAccepted((m as Collaborator)?.collab_status))
      .map((m) => String((m as Collaborator).user_id || ''))
      .filter((id) => id.length > 0);
  }, [filteredMembers]);

  const handleSelectAll = useCallback(() => {
    if (selectableMemberIds.length === 0) {
      setSelectedMembers(new Set());
      return;
    }

    const allSelected = selectableMemberIds.every((id) => selectedMembers.has(id));
    if (allSelected) {
      setSelectedMembers(new Set());
    } else {
      setSelectedMembers(new Set(selectableMemberIds));
    }
  }, [selectableMemberIds, selectedMembers]);

  const handleSendInvites = useCallback(async () => {
    if (!canManageChatMembers) {
      setInviteResponseToast({
        title: 'You do not have permission to invite members',
        message: '',
        variant: 'error',
      });
      return;
    }

    const selectedUserIds = Array.from(selectedMembers).filter((id) => id.trim().length > 0);
    if (selectedUserIds.length === 0) return;

    try {
      setIsSending(true);
      if (!stepId) return;

      await inviteStepCollaborators(
        stepId,
        selectedUserIds.map((uid) => ({ user_id: uid, collab_role: 'viewer' })),
      );

      setInviteResponseToast({
        title: 'Invitation sent successfully',
        message: '',
        variant: 'success',
      });

      setSelectedMembers(new Set());
      setSearchQuery('');
      onInviteSent?.();
      onClose();
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Failed to send invitations';
      console.error('Error sending invitations:', error);
      setInviteResponseToast({
        title: errorMessage || 'Failed to send invitations',
        message: '',
        variant: 'error',
      });
    } finally {
      setIsSending(false);
    }
  }, [
    selectedMembers,
    stepId,
    inviteStepCollaborators,
    canManageChatMembers,
    setInviteResponseToast,
    onInviteSent,
    onClose,
  ]);

  React.useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node) &&
        triggerRef.current &&
        !triggerRef.current.contains(event.target as Node)
      ) {
        onClose();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen, onClose, triggerRef]);

  React.useEffect(() => {
    if (isOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [isOpen]);

  React.useEffect(() => {
    if (!isOpen) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const triggerRect = triggerRef.current?.getBoundingClientRect();
  const position = triggerRect
    ? {
        top: triggerRect.bottom + 8,
        left: triggerRect.left,
      }
    : null;

  return (
    <div
      ref={dropdownRef}
      className="invite-team-dropdown"
      style={
        position
          ? {
              position: 'fixed',
              top: `${position.top}px`,
              left: `${position.left}px`,
            }
          : undefined
      }
    >
      <div className="invite-team-dropdown__search-container">
        <input
          ref={searchInputRef}
          type="text"
          className="invite-team-dropdown__search-input"
          placeholder="Search by name or email..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          disabled={isLoading || isSending}
        />
      </div>

      <div className="invite-team-dropdown__content">
        {isLoading ? (
          <div className="invite-team-dropdown__empty">
            <p>Loading team members...</p>
          </div>
        ) : filteredTeamMembers.length === 0 ? (
          <div className="invite-team-dropdown__empty">
            <p>No team members found</p>
          </div>
        ) : filteredMembers.length === 0 ? (
          <div className="invite-team-dropdown__empty">
            <p>No matching team members</p>
          </div>
        ) : (
          <>
            <label className="invite-team-dropdown__member-item invite-team-dropdown__select-all">
              <input
                type="checkbox"
                checked={
                  selectableMemberIds.length > 0 &&
                  selectableMemberIds.every((id) => selectedMembers.has(id))
                }
                onChange={handleSelectAll}
                disabled={isLoading || isSending || selectableMemberIds.length === 0}
                className="invite-team-dropdown__checkbox"
              />
              <span className="invite-team-dropdown__member-label">
                Select all ({selectableMemberIds.length})
              </span>
            </label>

            {filteredMembers.map((member) => {
              if (!member) return null;

              const collab = member as Collaborator;
              const memberId = String(collab.user_id || '');
              const collabStatus =
                typeof collab.collab_status === 'string' ? collab.collab_status : undefined;
              const displayName = String(collab.name || collab.user_name || collab.user_id || '');
              const displayEmail = String(collab.email || collab.user_email || '').trim();

              if (!memberId) return null;

              const isAcceptedCollaborator = isAccepted(collabStatus);
              const isSelected = isAcceptedCollaborator || selectedMembers.has(memberId);

              return (
                <label
                  key={memberId}
                  className={`invite-team-dropdown__member-item${isSelected ? ' invite-team-dropdown__member-item--selected' : ''}${isAcceptedCollaborator ? ' invite-team-dropdown__member-item--readonly' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => handleToggleMember(memberId, isAcceptedCollaborator)}
                    disabled={isLoading || isSending || isAcceptedCollaborator}
                    className="invite-team-dropdown__checkbox"
                  />
                  <div className="invite-team-dropdown__member-info">
                    <div className="invite-team-dropdown__member-name">
                      {displayName}
                      {isAccepted(collabStatus) && (
                        <span className="invite-team-dropdown__status-badge invite-team-dropdown__status-badge--accepted">
                          ✓ Accepted
                        </span>
                      )}
                      {collabStatus && !isAccepted(collabStatus) && (
                        <span
                          className={`invite-team-dropdown__status invite-team-dropdown__status--${String(collabStatus).toLowerCase()}`}
                        >
                          {String(collabStatus)}
                        </span>
                      )}
                    </div>
                    {displayEmail && (
                      <div className="invite-team-dropdown__member-email">{displayEmail}</div>
                    )}
                  </div>
                </label>
              );
            })}
          </>
        )}
      </div>

      {filteredTeamMembers.length > 0 && (
        <div className="invite-team-dropdown__footer">
          <button
            type="button"
            className="invite-team-dropdown__button invite-team-dropdown__button--cancel"
            onClick={onClose}
            disabled={isLoading || isSending}
          >
            Cancel
          </button>
          <button
            type="button"
            className="invite-team-dropdown__button invite-team-dropdown__button--send"
            onClick={handleSendInvites}
            disabled={
              isLoading ||
              isSending ||
              selectedMembers.size === 0 ||
              !canManageChatMembers
            }
          >
            {isSending
              ? 'Sending...'
              : `Send Invite${selectedMembers.size > 1 ? 's' : ''} (${selectedMembers.size})`}
          </button>
        </div>
      )}
    </div>
  );
};

export default InviteTeamDropdown;
