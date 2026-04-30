import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useAuth } from '../auth/hooks/useAuth';
import { useGetProject, useUpdateProject, type UpdateProjectRequest } from '../api/session-api';
import '../styles/InviteTeamDropdown.scss';
import type { GetProjectTeamMember } from '../api/session-api';

interface InviteTeamDropdownProps {
  teamMembers: GetProjectTeamMember[];
  isOpen: boolean;
  onClose: () => void;
  triggerRef: React.RefObject<HTMLButtonElement>;
  isLoading?: boolean;
  projectId?: string;
  onInviteSent?: () => void;
}

const InviteTeamDropdown: React.FC<InviteTeamDropdownProps> = ({
  teamMembers,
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

  // Filter out the current logged-in user from team members
  const filteredTeamMembers = useMemo(() => {
    if (!currentUser) return teamMembers;
    return teamMembers.filter((member) => {
      // Exclude current user by ID or email
      const memberId = member.id || member.user_id;
      return memberId !== currentUser.id && member.email !== currentUser.email;
    });
  }, [teamMembers, currentUser]);

  // Filter team members based on search query
  const filteredMembers = useMemo(() => {
    if (!searchQuery.trim()) {
      return filteredTeamMembers;
    }

    const query = searchQuery.toLowerCase();
    return filteredTeamMembers.filter((member) => {
      const fullName = `${member.first_name} ${member.last_name}`.toLowerCase();
      const email = (member.email || '').toLowerCase();
      return fullName.includes(query) || email.includes(query);
    });
  }, [searchQuery, filteredTeamMembers]);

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
      // Deselect all
      setSelectedMembers(new Set());
    } else {
      // Select all filtered members
      setSelectedMembers(new Set(filteredMembers.map((m) => m.id || m.user_id || '')));
    }
  }, [filteredMembers, selectedMembers.size]);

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

      // Get current project data
      const currentProject = await getProject(projectId);

      // Get selected members with full details
      const invitedMembers = filteredTeamMembers.filter((m) =>
        selectedMembers.has(m.id || m.user_id || '')
      );

      if (invitedMembers.length === 0) {
        alert('No team members selected');
        return;
      }

      // Combine existing team members with newly invited members
      const existingTeamMembers = currentProject.team_members || [];
      const existingIds = new Set(
        existingTeamMembers.map((m) => m.id || m.user_id)
      );

      // Build new team members array with new and existing members
      const newTeamMembers: UpdateProjectRequest['team_members'] = [
        // Keep existing members
        ...existingTeamMembers.map((m) => ({
          id: m.id || m.user_id || '',
          first_name: m.first_name,
          last_name: m.last_name,
          role: m.role || '',
        })),
        // Add newly invited members (if not already in the list)
        ...invitedMembers
          .filter((m) => !existingIds.has(m.id || m.user_id))
          .map((m) => ({
            id: m.id || m.user_id || '',
            first_name: m.first_name,
            last_name: m.last_name,
            role: m.role || '',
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
              const memberId = member.id || member.user_id || '';
              const isSelected = selectedMembers.has(memberId);
              const fullName = `${member.first_name} ${member.last_name}`.trim();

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
                    <div className="invite-team-dropdown__member-name">{fullName}</div>
                    {member.email && (
                      <div className="invite-team-dropdown__member-email">{member.email}</div>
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
