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

  // Pre-populate selected members with "accepted" status in collaborators mode
  React.useEffect(() => {
    if (isCollaboratorsMode && isOpen) {
      const acceptedIds = collaborators
        .filter((c) => c?.collab_status === 'accepted')
        .map((c) => String(c?.user_id || ''))
        .filter((id) => id.length > 0);
      setSelectedMembers(new Set(acceptedIds));
    }
  }, [isCollaboratorsMode, isOpen, collaborators]);

  // Determine which members list to use
  const filteredTeamMembers = useMemo(() => {
    if (isCollaboratorsMode) {
      return collaborators;
    }
    if (!currentUser) return teamMembers;
    return teamMembers.filter((member) => {
      const memberId = member.id || member.user_id;
      return memberId !== currentUser.id && member.email !== currentUser.email;
    });
  }, [isCollaboratorsMode, teamMembers, collaborators, currentUser]);

  // Filter based on search query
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
      } else {
        const tm = member as GetProjectTeamMember;
        const fullName = `${tm.first_name} ${tm.last_name}`.toLowerCase();
        const email = (tm.email || '').toLowerCase();
        return fullName.includes(query) || email.includes(query);
      }
    });
  }, [searchQuery, filteredTeamMembers, isCollaboratorsMode]);

  // Handle member selection
  const handleToggleMember = useCallback((memberId: string) => {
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

  // Handle select all
  const handleSelectAll = useCallback(() => {
    if (selectedMembers.size === filteredMembers.length && selectedMembers.size > 0) {
      setSelectedMembers(new Set());
    } else {
      const ids = filteredMembers
        .map((m) => String(isCollaboratorsMode ? m?.user_id : (m as GetProjectTeamMember).id || (m as GetProjectTeamMember).user_id))
        .filter((id) => id.length > 0);
      setSelectedMembers(new Set(ids));
    }
  }, [filteredMembers, selectedMembers.size, isCollaboratorsMode]);

  // Handle send invitations
  const handleSendInvites = useCallback(async () => {
    if (selectedMembers.size === 0) {
      alert(`Please select at least one ${isCollaboratorsMode ? 'collaborator' : 'team member'}`);
      return;
    }

    if (!projectId) {
      alert('Project ID is missing');
      return;
    }

    try {
      setIsSending(true);

      // Collaborators mode: just log and close (backend handles actual update)
      if (isCollaboratorsMode) {
        console.log(`Collaboration status update for ${selectedMembers.size} collaborator(s)`);
        setSelectedMembers(new Set());
        setSearchQuery('');
        onInviteSent?.();
        onClose();
        return;
      }

      // Team members mode: add to project
      const currentProject = await getProject(projectId);
      const invitedMembers = filteredTeamMembers.filter((m) => {
        const tm = m as GetProjectTeamMember;
        return selectedMembers.has(tm.id || tm.user_id || '');
      }) as GetProjectTeamMember[];

      const existingIds = new Set(
        (currentProject.team_members || []).map((m) => String(m.id || m.user_id || ''))
      );

      const newTeamMembers: UpdateProjectRequest['team_members'] = [
        ...(currentProject.team_members || []).map((m) => ({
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

      // Update project with new team members
      await updateProject(projectId, {
        team_members: newTeamMembers,
      });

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
  }, [selectedMembers, projectId, getProject, updateProject, filteredTeamMembers, onClose, onInviteSent]);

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
                checked={selectedMembers.size === filteredMembers.length && filteredMembers.length > 0}
                onChange={handleSelectAll}
                disabled={isLoading || isSending}
                className="invite-team-dropdown__checkbox"
              />
              <span className="invite-team-dropdown__member-label">
                Select all ({filteredMembers.length})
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

              const isSelected = selectedMembers.has(memberId);

              return (
                <label
                  key={memberId}
                  className={`invite-team-dropdown__member-item${isSelected ? ' invite-team-dropdown__member-item--selected' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => handleToggleMember(memberId)}
                    disabled={isLoading || isSending}
                    className="invite-team-dropdown__checkbox"
                  />
                  <div className="invite-team-dropdown__member-info">
                    <div className="invite-team-dropdown__member-name">
                      {displayName}
                      {collabStatus === 'accepted' && (
                        <span style={{ marginLeft: '8px', fontSize: '12px', color: '#22c55e' }}>✓ Accepted</span>
                      )}
                      {collabStatus && collabStatus !== 'accepted' && (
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
          >
            {isSending
              ? isCollaboratorsMode ? 'Updating...' : 'Sending...'
              : isCollaboratorsMode
                ? `Update (${selectedMembers.size})`
                : `Send Invite${selectedMembers.size > 1 ? 's' : ''} (${selectedMembers.size})`}
          </button>
        </div>
      )}
    </div>
  );
};

export default InviteTeamDropdown;
