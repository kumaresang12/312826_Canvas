import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  useCreateCollabChatSession,
  useGetProject,
  useUpdateProject,
  useInviteStepCollaborators,
  type UpdateProjectRequest,
} from '../api/session-api';
import type { GetProjectTeamMember } from '../api/session-api';
import { useAuth } from '../auth/hooks/useAuth';
import '../styles/InviteTeamDropdown.scss';

type Collaborator = {
  user_id?: string;
  name?: string;
  user_name?: string;
  collab_status?: string;
  [key: string]: unknown;
};

const ACCEPTED_COLLAB_STATUS = 'accepted';

interface InviteTeamDropdownProps {
  teamMembers?: GetProjectTeamMember[];
  collaborators?: Array<Record<string, unknown>>;
  isOpen: boolean;
  onClose: () => void;
  triggerRef: React.RefObject<HTMLButtonElement>;
  isLoading?: boolean;
  projectId?: string;
  journeyId?: string;
  stepId?: string;
  onInviteSent?: () => void;
}

const InviteTeamDropdown: React.FC<InviteTeamDropdownProps> = ({
  teamMembers = [],
  collaborators = [],
  isOpen,
  onClose,
  triggerRef,
  isLoading = false,
  projectId,
  journeyId,
  stepId,
  onInviteSent,
}) => {
  const { user: currentUser } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<Set<string>>(new Set());
  const [isSending, setIsSending] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const getProject = useGetProject();
  const updateProject = useUpdateProject();
  const createCollabChatSession = useCreateCollabChatSession();
  const inviteStepCollaborators = useInviteStepCollaborators();

  const isCollaboratorsMode = collaborators.length > 0;

  React.useEffect(() => {
    if (isOpen) {
      setSelectedMembers(new Set());
    }
  }, [isOpen]);

  const filteredTeamMembers = useMemo(() => {
    if (isCollaboratorsMode) {
      return collaborators;
    }
    if (!currentUser) return teamMembers;
    return teamMembers.filter((member) => {
      const memberId = member.id || member.user_id;
      return memberId !== currentUser.id && member.email !== currentUser.email;
    });
  }, [isCollaboratorsMode, collaborators, teamMembers, currentUser]);

  const filteredMembers = useMemo(() => {
    if (!searchQuery.trim()) {
      return filteredTeamMembers;
    }

    const query = searchQuery.toLowerCase();
    return filteredTeamMembers.filter((member) => {
      if (isCollaboratorsMode) {
        const collab = member as Collaborator;
        const name = String(collab.name || collab.user_name || collab.user_id || '').toLowerCase();
        return name.includes(query);
      }

      const tm = member as GetProjectTeamMember;
      const fullName = `${tm.first_name} ${tm.last_name}`.toLowerCase();
      const email = (tm.email || '').toLowerCase();
      return fullName.includes(query) || email.includes(query);
    });
  }, [searchQuery, filteredTeamMembers, isCollaboratorsMode]);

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
    if (!isCollaboratorsMode) {
      return filteredMembers
        .map((m) =>
          String((m as GetProjectTeamMember).id || (m as GetProjectTeamMember).user_id || '')
        )
        .filter((id) => id.length > 0);
    }

    return filteredMembers
      .filter((m) => (m as Collaborator)?.collab_status !== ACCEPTED_COLLAB_STATUS)
      .map((m) => String((m as Collaborator).user_id || ''))
      .filter((id) => id.length > 0);
  }, [filteredMembers, isCollaboratorsMode]);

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
    if (selectedMembers.size === 0) {
      alert(`Please select at least one ${isCollaboratorsMode ? 'collaborator' : 'team member'}`);
      return;
    }

    if (!projectId) {
      alert('Project ID is missing');
      return;
    }

    if (!journeyId) {
      alert('Journey ID is missing');
      return;
    }

    if (!stepId) {
      alert('Step ID is missing');
      return;
    }

    try {
      setIsSending(true);

      const selectedUserIds = Array.from(selectedMembers).filter((id) => id.trim().length > 0);

      if (!isCollaboratorsMode) {
        const currentProject = await getProject(projectId);
        const invitedMembers = filteredTeamMembers.filter((m) => {
          const tm = m as GetProjectTeamMember;
          return selectedMembers.has(String(tm.id || tm.user_id || ''));
        }) as GetProjectTeamMember[];

        if (invitedMembers.length === 0) {
          alert('No team members selected');
          return;
        }

        const existingTeamMembers = currentProject.team_members || [];
        const existingIds = new Set(
          existingTeamMembers.map((m) => String(m.id || m.user_id || ''))
        );

        const newTeamMembers: UpdateProjectRequest['team_members'] = [
          ...existingTeamMembers.map((m) => ({
            id: String(m.id || m.user_id || ''),
            first_name: String(m.first_name || ''),
            last_name: String(m.last_name || ''),
            role: String(m.role || ''),
          })),
          ...invitedMembers
            .filter((m) => !existingIds.has(String(m.id || m.user_id || '')))
            .map((m) => ({
              id: String(m.id || m.user_id || ''),
              first_name: String(m.first_name || ''),
              last_name: String(m.last_name || ''),
              role: String(m.role || ''),
            })),
        ];

        await updateProject(projectId, {
          team_members: newTeamMembers,
        });
      }

      if (isCollaboratorsMode) {
        // Use the dedicated collab invite endpoint which batch-invites all
        // selected users and handles already-invited cases gracefully.
        await inviteStepCollaborators(
          stepId,
          selectedUserIds.map((uid) => ({ user_id: uid, collab_role: 'viewer' })),
        );
      } else {
        await Promise.all(
          selectedUserIds.map((invitedUserId) =>
            createCollabChatSession({
              project_id: projectId,
              journey_id: journeyId,
              step_id: stepId,
              invited_user_id: invitedUserId,
            })
          )
        );
      }

      setSelectedMembers(new Set());
      setSearchQuery('');
      onInviteSent?.();
      onClose();
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Failed to send invitations';
      console.error('Error sending invitations:', error);
      alert(`Failed to send invitations: ${errorMessage}`);
    } finally {
      setIsSending(false);
    }
  }, [
    selectedMembers,
    isCollaboratorsMode,
    projectId,
    journeyId,
    stepId,
    getProject,
    filteredTeamMembers,
    updateProject,
    inviteStepCollaborators,
    createCollabChatSession,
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

              let memberId: string;
              let collabStatus: string | undefined;
              let displayName: string;
              let displayEmail: string;

              if (isCollaboratorsMode) {
                const collab = member as Collaborator;
                memberId = String(collab.user_id || '');
                collabStatus =
                  typeof collab.collab_status === 'string' ? collab.collab_status : undefined;
                displayName = String(collab.name || collab.user_name || collab.user_id || '');
                displayEmail = '';
              } else {
                const tm = member as GetProjectTeamMember;
                memberId = String(tm.id || tm.user_id || '');
                collabStatus = undefined;
                displayName = `${tm.first_name} ${tm.last_name}`.trim();
                displayEmail = tm.email || '';
              }

              if (!memberId) return null;

              const isAcceptedCollaborator =
                isCollaboratorsMode && collabStatus === ACCEPTED_COLLAB_STATUS;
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
                      {collabStatus === ACCEPTED_COLLAB_STATUS && (
                        <span style={{ marginLeft: '8px', fontSize: '12px', color: '#22c55e' }}>
                          ✓ Accepted
                        </span>
                      )}
                      {collabStatus && collabStatus !== ACCEPTED_COLLAB_STATUS && (
                        <span style={{ marginLeft: '8px', fontSize: '12px', color: '#f59e0b' }}>
                          ({String(collabStatus)})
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
            disabled={isLoading || isSending || selectedMembers.size === 0}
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
