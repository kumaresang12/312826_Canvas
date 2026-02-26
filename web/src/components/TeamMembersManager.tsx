import { Dropdown, type DropdownOption, IconButton, Input } from '@reinvention-ai/canvas-core';
import type { FC } from 'react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { FiCheck, FiSearch } from 'react-icons/fi';
import { IoFilter } from 'react-icons/io5';

import { useAuth } from '../auth/hooks/useAuth';
import type { StrategyFlowStepUser } from '../utils/journeyFlowTypes';

export type TeamMemberRole = 'Owner' | 'Reviewer' | 'Editor';

export interface TeamMember extends StrategyFlowStepUser {
  role?: TeamMemberRole;
  email?: string;
}

// Available users to add to the team
const AVAILABLE_USERS = [
  { id: 'u1', name: 'Christo Roven', email: 'christo.roven@example.com' },
  { id: 'u2', name: 'Roven Christo', email: 'roven.christo@example.com' },
  { id: 'u3', name: 'Rachel Lynn', email: 'rachel.lynn@example.com' },
  { id: 'u4', name: 'Kaylynn Saris', email: 'kaylynn.saris@example.com' },
  { id: 'u5', name: 'Martin Hogger', email: 'martin.hogger@example.com' },
];

const AVATAR_STYLES: Record<string, string> = {
  'current-user': 'bg-blue-100 border-blue-500 text-blue-900',
  u1: 'bg-blue-100 border-blue-400 text-blue-900',
  u2: 'bg-pink-100 border-pink-400 text-pink-900',
  u3: 'bg-accent-teal-pale border-accent-teal text-text-primary',
  u4: 'bg-warning-light border-warning text-warning-text',
  u5: 'bg-info-light border-info text-info-text',
};

// Role options for non-owners (excludes Owner - only logged-in user can be owner)
const ROLE_OPTIONS: DropdownOption[] = [
  { id: 'reviewer', label: 'Reviewer', value: 'Reviewer' },
  { id: 'editor', label: 'Editor', value: 'Editor' },
];

const getAvatarClasses = (userId: string) =>
  AVATAR_STYLES[userId] ?? 'bg-bg-muted border-border-default text-text-secondary';

const getInitials = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : (parts[0]?.[1] ?? '');
  return `${first}${last}`.toUpperCase();
};

interface TeamMembersManagerProps {
  initialMembers?: TeamMember[];
  onMembersChange?: (members: TeamMember[]) => void;
}

const TeamMembersManager: FC<TeamMembersManagerProps> = ({ initialMembers, onMembersChange }) => {
  const { user: currentUser } = useAuth();
  const [query, setQuery] = useState('');
  const [showAddUsers, setShowAddUsers] = useState(false);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const inputId = useId();

  // Initialize team members with the logged-in user as Owner (only owner)
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>(() => {
    // If initialMembers is explicitly provided, use it (even if empty)
    if (initialMembers !== undefined) {
      return initialMembers;
    }

    // Only add owner if no initialMembers provided at all
    const owner: TeamMember = {
      id: 'current-user',
      name: currentUser?.name ?? 'Current User',
      email: currentUser?.email,
      role: 'Owner',
    };

    return [owner];
  });

  useEffect(() => {
    // Update only if initialMembers is explicitly provided and has changed
    if (initialMembers !== undefined) {
      setTeamMembers(initialMembers);
    }
  }, [initialMembers]);

  const filteredAvailableUsers = useMemo(() => {
    const term = query.trim().toLowerCase();
    const teamMemberIds = new Set(teamMembers.map((m) => m.id));

    // Filter out users already in team
    const available = AVAILABLE_USERS.filter((u) => !teamMemberIds.has(u.id));

    if (!term) return available;
    return available.filter(
      (user) => user.name.toLowerCase().includes(term) || user.email.toLowerCase().includes(term)
    );
  }, [query, teamMembers]);

  const handleRoleChange = (memberId: string, newRole: TeamMemberRole) => {
    // Prevent changing the owner's role
    const member = teamMembers.find((m) => m.id === memberId);
    if (member?.role === 'Owner') {
      return;
    }

    // Prevent changing any user to Owner role
    if (newRole === 'Owner') {
      return;
    }

    setTeamMembers((prev) => {
      const updated = prev.map((member) =>
        member.id === memberId ? { ...member, role: newRole } : member
      );
      onMembersChange?.(updated);
      return updated;
    });
  };

  const handleAddSelectedUsers = () => {
    const usersToAdd = AVAILABLE_USERS.filter((u) => selectedUserIds.includes(u.id)).map((u) => ({
      ...u,
      role: 'Editor' as TeamMemberRole,
    }));

    setTeamMembers((prev) => {
      const updated = [...prev, ...usersToAdd];
      onMembersChange?.(updated);
      return updated;
    });

    setSelectedUserIds([]);
    setQuery('');
    setShowAddUsers(false);
  };

  const toggleUserSelection = (id: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleResetSearch = () => {
    setQuery('');
    setSelectedUserIds([]);
  };

  // Close dropdown when clicking outside
  useEffect(() => {
    if (!showAddUsers) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowAddUsers(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowAddUsers(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [showAddUsers]);

  return (
    <div className="flex flex-col gap-spacing-md">
      {/* Add Users Section */}
      <div ref={dropdownRef} className="relative flex flex-col gap-spacing-sm">
        <div className="flex items-end gap-spacing-sm">
          <div className="flex-1">
            <Input
              id={inputId}
              label="Add email, names"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                if (event.target.value.trim() !== '') {
                  setShowAddUsers(true);
                }
              }}
              onFocus={() => {
                if (query.trim() !== '' || filteredAvailableUsers.length > 0) {
                  setShowAddUsers(true);
                }
              }}
              placeholder="Search"
              aria-label="Add email or names"
              startIcon={<FiSearch className="h-4 w-4" />}
              className="w-full h-10 py-0 focus:ring-offset-0"
            />
          </div>
          <IconButton
            icon={IoFilter}
            iconSize={20}
            aria-label="Filter users"
            size="xl"
            variant="outlined"
            color="primary"
            shape="rounded"
            className="!border-border-default !bg-bg-default !text-text-secondary hover:!bg-bg-hover"
          />
        </div>

        {/* Available Users to Add */}
        {showAddUsers && (
          <div className="absolute top-full left-0 right-0 z-50 mt-1 border border-border-default rounded-lg bg-bg-default shadow-lg overflow-hidden">
            <div className="flex flex-col gap-spacing-xs max-h-64 overflow-y-auto p-spacing-sm">
              {filteredAvailableUsers.length === 0 ? (
                <div className="py-spacing-md text-center text-body-sm text-text-secondary">
                  No users found
                </div>
              ) : (
                filteredAvailableUsers.map((user) => {
                  const isSelected = selectedUserIds.includes(user.id);
                  return (
                    <button
                      key={user.id}
                      type="button"
                      onClick={() => toggleUserSelection(user.id)}
                      className={`flex w-full items-center justify-between rounded-md border px-spacing-sm py-spacing-xs text-left transition-colors ${
                        isSelected
                          ? 'border-border-default bg-bg-muted'
                          : 'border-transparent bg-transparent hover:bg-bg-hover'
                      }`}
                    >
                      <span className="flex items-center gap-spacing-sm">
                        {isSelected && (
                          <span
                            className="flex h-5 w-5 items-center justify-center rounded border-2 border-text-primary bg-text-primary text-text-inverse"
                            aria-hidden="true"
                          >
                            <FiCheck className="h-3 w-3" />
                          </span>
                        )}
                        {!isSelected && (
                          <span
                            className="flex h-5 w-5 items-center justify-center rounded border-2 border-border-default bg-bg-default"
                            aria-hidden="true"
                          />
                        )}
                        <span
                          className={`flex h-7 w-7 items-center justify-center rounded-full border text-body-xs font-medium ${getAvatarClasses(
                            user.id
                          )}`}
                        >
                          {getInitials(user.name)}
                        </span>
                        <div className="flex flex-col">
                          <span className="text-body-sm text-text-primary">{user.name}</span>
                        </div>
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex justify-end gap-spacing-sm px-spacing-sm py-spacing-sm border-t border-border-default bg-bg-default">
              <button
                type="button"
                onClick={handleResetSearch}
                className="px-spacing-md py-spacing-xs text-body-sm text-text-secondary hover:text-text-primary transition-colors"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={handleAddSelectedUsers}
                disabled={selectedUserIds.length === 0}
                className="px-spacing-md py-spacing-xs rounded bg-accent-teal text-white text-body-sm font-medium hover:brightness-95 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                Add
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Team Members List */}
      <div className="flex flex-col gap-spacing-sm">
        {teamMembers.map((member) => {
          const isOwner = member.role === 'Owner';
          return (
            <div
              key={member.id}
              className="flex items-center justify-between rounded-md border border-border-default bg-bg-default px-spacing-md py-spacing-sm"
            >
              <div className="flex items-center gap-spacing-sm">
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-full border text-body-sm font-medium ${getAvatarClasses(
                    member.id
                  )}`}
                >
                  {getInitials(member.name)}
                </span>
                <span className="text-body-md text-text-primary">{member.name}</span>
              </div>
              <div className="min-w-[140px]">
                {isOwner ? (
                  <div className="px-spacing-sm py-spacing-xs text-body-sm text-text-secondary font-medium">
                    Owner
                  </div>
                ) : (
                  <Dropdown
                    options={ROLE_OPTIONS}
                    value={member.role || 'Editor'}
                    onChange={(value) => handleRoleChange(member.id, value as TeamMemberRole)}
                    className="w-full"
                    placeholder="Select role"
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default TeamMembersManager;
