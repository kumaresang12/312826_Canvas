import { Dropdown, type DropdownOption, IconButton, Input } from '@reinvention-ai/canvas-core';
import type { FC } from 'react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { FiCheck, FiSearch } from 'react-icons/fi';
import { IoFilter } from 'react-icons/io5';

import { useAuth } from '../auth/hooks/useAuth';
import type { StrategyFlowStepUser } from '../utils/journeyFlowTypes';

export type TeamMemberRole = 'Owner' | 'Reviewer' | 'Editor';

export interface TeamMember extends StrategyFlowStepUser {
  first_name: string;
  last_name: string;
  role?: TeamMemberRole;
  email?: string;
}

// Available users to add to the team
const AVAILABLE_USERS = [
  {
    id: 'u1',
    name: 'Christo Roven',
    first_name: 'Christo',
    last_name: 'Roven',
    email: 'christo.roven@example.com',
  },
  {
    id: 'u2',
    name: 'Roven Christo',
    first_name: 'Roven',
    last_name: 'Christo',
    email: 'roven.christo@example.com',
  },
  {
    id: 'u3',
    name: 'Rachel Lynn',
    first_name: 'Rachel',
    last_name: 'Lynn',
    email: 'rachel.lynn@example.com',
  },
  {
    id: 'u4',
    name: 'Kaylynn Saris',
    first_name: 'Kaylynn',
    last_name: 'Saris',
    email: 'kaylynn.saris@example.com',
  },
  {
    id: 'u5',
    name: 'Martin Hogger',
    first_name: 'Martin',
    last_name: 'Hogger',
    email: 'martin.hogger@example.com',
  },
];

const AVATAR_STYLES: Record<string, string> = {
  'current-user': 'bg-blue-100 outline-blue-400',
  u1: 'bg-blue-100 outline-blue-400',
  u2: 'bg-pink-100 outline-pink-400',
  u3: 'bg-teal-100 outline-teal-400',
  u4: 'bg-pink-100 outline-pink-300',
  u5: 'bg-purple-100 outline-purple-300',
};

// Role options for dropdowns
const OWNER_ROLE_OPTION: DropdownOption = {
  id: 'owner',
  label: 'Owner',
  value: 'Owner',
};

const NON_OWNER_ROLE_OPTIONS: DropdownOption[] = [
  { id: 'editor', label: 'Editor', value: 'Editor' },
  { id: 'reviewer', label: 'Reviewer', value: 'Reviewer' },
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

  // Initialize team members with the logged-in user as Owner when no initial list (undefined or empty)
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>(() => {
    if (initialMembers !== undefined && initialMembers.length > 0) {
      return initialMembers;
    }

    const fullName = currentUser?.name ?? 'Current User';
    const nameParts = fullName.trim().split(/\s+/);
    const firstName = nameParts[0] ?? '';
    const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : '';

    const owner: TeamMember = {
      id: 'current-user',
      name: fullName,
      first_name: firstName,
      last_name: lastName,
      email: currentUser?.email,
      role: 'Owner',
    };

    return [owner];
  });

  useEffect(() => {
    if (initialMembers !== undefined && initialMembers.length > 0) {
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
    const usersToAdd: TeamMember[] = AVAILABLE_USERS.filter((u) =>
      selectedUserIds.includes(u.id)
    ).map((u) => ({
      id: u.id,
      name: u.name,
      first_name: u.first_name,
      last_name: u.last_name,
      email: u.email,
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

  const handleRemoveMember = (memberId: string) => {
    setTeamMembers((prev) => {
      const updated = prev.filter((m) => m.id !== memberId);
      onMembersChange?.(updated);
      return updated;
    });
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

        {/* Added Members (non-owners) shown below search */}
        {teamMembers.filter((m) => m.role !== 'Owner').length > 0 && (
          <div className="flex flex-col gap-spacing-xs">
            {teamMembers
              .filter((m) => m.role !== 'Owner')
              .map((member) => (
                <div
                  key={member.id}
                  className="flex items-center justify-between rounded-md border border-border-default bg-bg-default pl-[6px] pr-spacing-md py-[6px]"
                >
                  <div className="flex items-center gap-spacing-sm">
                    <div
                      className={`w-6 h-6 px-1.5 rounded-xl outline outline-1 outline-offset-[-1px] inline-flex flex-col justify-center items-center gap-2 ${getAvatarClasses(member.id)}`}
                    >
                      <div className="justify-start text-indigo-950 text-[10px] font-normal font-['Graphik'] leading-5">
                        {getInitials(member.name)}
                      </div>
                    </div>
                    <span className="text-body-md text-text-primary">{member.name}</span>
                  </div>
                  <div className="flex items-center gap-spacing-sm">
                    <div className="min-w-[120px]">
                      <Dropdown
                        options={NON_OWNER_ROLE_OPTIONS}
                        value={member.role || 'Editor'}
                        onChange={(value) => handleRoleChange(member.id, value as TeamMemberRole)}
                        className="w-full"
                        placeholder="Select role"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveMember(member.id)}
                      className="text-text-secondary hover:text-text-primary transition-colors text-lg leading-none"
                      aria-label={`Remove ${member.name}`}
                    >
                      ×
                    </button>
                  </div>
                </div>
              ))}
          </div>
        )}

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
                        <div
                          className={`w-6 h-6 px-1.5 rounded-xl outline outline-1 outline-offset-[-1px] inline-flex flex-col justify-center items-center gap-2 ${getAvatarClasses(user.id)}`}
                        >
                          <div className="justify-start text-indigo-950 text-[10px] font-normal font-['Graphik'] leading-5">
                            {getInitials(user.name)}
                          </div>
                        </div>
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

      {/* Owner row */}
      <div className="flex flex-col gap-spacing-sm">
        {teamMembers
          .filter((m) => m.role === 'Owner')
          .map((member) => (
            <div
              key={member.id}
              className="flex items-center justify-between rounded-md border border-border-default bg-bg-default pl-[6px] pr-spacing-md py-[6px]"
            >
              <div className="flex items-center gap-spacing-sm">
                <div
                  className={`w-6 h-6 px-1.5 rounded-xl outline outline-1 outline-offset-[-1px] inline-flex flex-col justify-center items-center gap-2 ${getAvatarClasses(member.id)}`}
                >
                  <div className="justify-start text-indigo-950 text-[10px] font-normal font-['Graphik'] leading-5">
                    {getInitials(member.name)}
                  </div>
                </div>
                <span className="text-body-md text-text-primary">{member.name}</span>
              </div>
              <div className="min-w-[140px]">
                <Dropdown
                  options={[OWNER_ROLE_OPTION]}
                  value={member.role || 'Owner'}
                  onChange={(value) => handleRoleChange(member.id, value as TeamMemberRole)}
                  className="w-full"
                  placeholder="Select role"
                  disabled={true}
                />
              </div>
            </div>
          ))}
      </div>
    </div>
  );
};

export default TeamMembersManager;
