import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useAuth } from '../auth/hooks/useAuth';
import { useGetProject, useUpdateProject, type UpdateProjectRequest } from '../api/session-api';
import '../styles/InviteTeamDropdown.scss';
import type { GetProjectTeamMember } from '../api/session-api';

type Collaborator = {
  user_id?: string;
  name?: string;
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

  const isCollaboratorsMode = collaborators.length > 0;

  // Reset selected members on open.
  // Accepted collaborators are displayed as locked-checked and are not part of selectable invites.
  React.useEffect(() => {
    if (isOpen) {
      setSelectedMembers(new Set());
    }
  }, [isOpen]);

  // Determine which members list to use
  const filteredTeamMembers = useMemo(() => {
    if (isCollaboratorsMode) {
      return collaborators;
    }
    if (!currentUser) return teamMembers;
    return teamMembers.filter((member) => {
      // Exclude current user by ID or email
      const memberId = member.id || member.user_id;
      return memberId !== currentUser.id && member.email !== currentUser.email;
    });
  }, [isCollaboratorsMode, collaborators, teamMembers, currentUser]);

  // Filter team members based on search query
  const filteredMembers = useMemo(() => {
    if (!searchQuery.trim()) {
      return filteredTeamMembers;
    }

    const query = searchQuery.toLowerCase();
    return filteredTeamMembers.filter((member) => {
      if (isCollaboratorsMode) {
        const collab = member as Collaborator;
        const name = String(collab.name || '').toLowerCase();
        return name.includes(query);
      }

      const tm = member as GetProjectTeamMember;
      const fullName = `${tm.first_name} ${tm.last_name}`.toLowerCase();
      const email = (tm.email || '').toLowerCase();
      return fullName.includes(query) || email.includes(query);
    });
  }, [searchQuery, filteredTeamMembers, isCollaboratorsMode]);

  // Handle member selection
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
        .map((m) => String((m as GetProjectTeamMember).id || (m as GetProjectTeamMember).user_id || ''))
        .filter((id) => id.length > 0);
    }

    return filteredMembers
      .filter((m) => (m as Collaborator)?.collab_status !== ACCEPTED_COLLAB_STATUS)
      .map((m) => String((m as Collaborator).user_id || ''))
      .filter((id) => id.length > 0);
  }, [filteredMembers, isCollaboratorsMode]);

  // Handle select all (only selectable/non-accepted members)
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

  // Handle send invitations
  const handleSendInvites = useCallback(async () => {
    if (selectedMembers.size === 0) {
      alert('Please select at least one team member to invite');
      return;
    }

    if (!projectId) {
      alert('Project ID is missing');
      return;
    }

    try {
      setIsSending(true);

      // Collaborators mode: backend integration TBD; keep current UX behavior.
      if (isCollaboratorsMode) {
        console.log(`Collaboration invite update for ${selectedMembers.size} collaborator(s)`);
        setSelectedMembers(new Set());
        setSearchQuery('');
        onInviteSent?.();
        onClose();
        return;
      }

      // Get current project data
      const currentProject = await getProject(projectId);

      // Get selected members with full details
      const invitedMembers = filteredTeamMembers.filter((m) => {
        const tm = m as GetProjectTeamMember;
        return selectedMembers.has(String(tm.id || tm.user_id || ''));
      }) as GetProjectTeamMember[];

      if (invitedMembers.length === 0) {
        alert('No team members selected');
        return;
      }

      // Combine existing team members with newly invited members
      const existingTeamMembers = currentProject.team_members || [];
      const existingIds = new Set(
        existingTeamMembers.map((m) => String(m.id || m.user_id || ''))
      );

      // Build new team members array with new and existing members
      const newTeamMembers: UpdateProjectRequest['team_members'] = [
        // Keep existing members
        ...existingTeamMembers.map((m) => ({
          id: String(m.id || m.user_id || ''),
          first_name: String(m.first_name || ''),
          last_name: String(m.last_name || ''),
          role: String(m.role || ''),
        })),
        // Add newly invited members (if not already in the list)
        ...invitedMembers
          .filter((m) => !existingIds.has(String(m.id || m.user_id || '')))
          .map((m) => ({
            id: String(m.id || m.user_id || ''),
            first_name: String(m.first_name || ''),
            last_name: String(m.last_name || ''),
            role: String(m.role || ''),
          })),
      ];

      // Update project with new team members
      // Backend will automatically send notifications to the newly added members
      await updateProject(projectId, {
        team_members: newTeamMembers,
      });

      // Success
      const successMessage = `Invitations sent to ${invitedMembers.length} team member(s)`;
      console.log(successMessage, invitedMembers);

      // Reset state and close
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
  }, [selectedMembers, projectId, getProject, updateProject, filteredTeamMembers, onClose, onInviteSent, isCollaboratorsMode]);

  // Handle click outside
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

  // Focus search input when dropdown opens
  React.useEffect(() => {
    if (isOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [isOpen]);

  // Handle escape key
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

  // Calculate dropdown position
  const triggerRect = triggerRef.current?.getBoundingClientRect();
  const position = triggerRect ? {
    top: triggerRect.bottom + 8,
    left: triggerRect.left,
  } : null;

  return (
    <div
      ref={dropdownRef}
      className="invite-team-dropdown"
      style={position ? {
        position: 'fixed',
        top: `${position.top}px`,
        left: `${position.left}px`,
      } : undefined}
    >
      {/* Search input */}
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

      {/* Team members list */}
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
            {/* Select all checkbox */}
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

            {/* Individual members */}
            {filteredMembers.map((member) => {
              if (!member) return null;
              
              let memberId: string;
              let collabStatus: string | undefined;
              let displayName: string;
              let displayEmail: string;

              if (isCollaboratorsMode) {
                const collab = member as Collaborator;
                memberId = String(collab.user_id || '');
                collabStatus = typeof collab.collab_status === 'string' ? collab.collab_status : undefined;
                displayName = String(collab.name || '');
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
                        <span style={{ marginLeft: '8px', fontSize: '12px', color: '#22c55e' }}>✓ Accepted</span>
                      )}
                      {collabStatus && collabStatus !== ACCEPTED_COLLAB_STATUS && (
                        <span style={{ marginLeft: '8px', fontSize: '12px', color: '#f59e0b' }}>({String(collabStatus)})</span>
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

      {/* Action buttons */}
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
            title={selectedMembers.size === 0 ? 'Select at least one member' : ''}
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
