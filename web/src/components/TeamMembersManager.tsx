import { Dropdown, type DropdownOption } from '@reinvention-ai/canvas-core';
import type { FC } from 'react';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { FiCalendar, FiCheck, FiSearch, FiTrash2 } from 'react-icons/fi';

import type { ProjectRoleOption } from '../api/session-api';
import { useAuth } from '../auth/hooks/useAuth';
import { getConfig } from '../config/runtime';
import {
  getProjectRoleDisplayLabel,
  PROJECT_ROLE_NAMES,
  useProjectRoles,
} from '../hooks/useProjectRbac';
import type { StrategyFlowStepUser } from '../utils/journeyFlowTypes';

/**
 * Role is a free-form string sourced from GET /v1/projects/roles so the UI
 * stays in sync with the backend without recompiling. Treat
 * {@link PROJECT_ROLE_NAMES} as the canonical project-role identifiers.
 */
export type TeamMemberRole = string;

const PROJECT_OWNER_ROLE: TeamMemberRole = PROJECT_ROLE_NAMES.OWNER;
const DEFAULT_NEW_MEMBER_ROLE: TeamMemberRole = PROJECT_ROLE_NAMES.MEMBER;

export interface TeamMember extends StrategyFlowStepUser {
  first_name: string;
  last_name: string;
  role?: TeamMemberRole;
  email?: string;
}

interface ApiUser {
  user_id: string;
  given_name: string;
  family_name: string;
  email: string;
}

const BASE_AVATAR_STYLES: Record<string, string> = {
  u1: 'bg-blue-100/30 outline-blue-400',
  u2: 'bg-pink-100/30 outline-pink-400',
  u3: 'bg-teal-100/30 outline-teal-400',
  u4: 'bg-pink-100/30 outline-pink-300',
  u5: 'bg-purple-100/30 outline-purple-300',
};

const CURRENT_USER_AVATAR_STYLE = 'bg-blue-100/30 outline-blue-400';

const slugifyRole = (role: string): string =>
  role.trim().toLowerCase().replace(/\s+/g, '-') || 'role';

const toDropdownOption = (role: ProjectRoleOption): DropdownOption => ({
  id: slugifyRole(role.role_name) || role.role_id,
  // Visible label is the short form ("Owner" / "Editor" / "Member"); value
  // stays the canonical "Project Owner" / etc. for storage and POSTs.
  label: getProjectRoleDisplayLabel(role.role_name),
  value: role.role_name,
});

const isOwnerRole = (role: TeamMemberRole | undefined): boolean =>
  typeof role === 'string' && role.trim().toLowerCase().includes('owner');

const getFirstInitial = (name: string): string => {
  const trimmed = name.trim();
  return trimmed ? trimmed[0].toUpperCase() : '';
};

interface TeamMembersManagerProps {
  initialMembers?: TeamMember[];
  onMembersChange?: (members: TeamMember[]) => void;
  /** Server-resolved permission. When false, add/edit/remove UI is hidden (AC4/AC10). */
  canManageMembers?: boolean;
}

const TeamMembersManager: FC<TeamMembersManagerProps> = ({
  initialMembers,
  onMembersChange,
  canManageMembers = true,
}) => {
  const { user: currentUser } = useAuth();
  const { roles, assignableRoles } = useProjectRoles();

  const [availableUsers, setAvailableUsers] = useState<TeamMember[]>([]);
  const [availableUsersLoading, setAvailableUsersLoading] = useState(false);
  const [availableUsersError, setAvailableUsersError] = useState<string | null>(null);

  useEffect(() => {
    const fetchAvailableUsers = async () => {
      setAvailableUsersLoading(true);
      setAvailableUsersError(null);
      try {
        const apiBaseUrl = getConfig('VITE_API_BASE_URL');
        const response = await fetch(`${apiBaseUrl}/v1/users`, {
          method: 'GET',
          credentials: 'include',
        });
        if (!response.ok) {
          throw new Error(`Failed to fetch users: ${response.status} ${response.statusText}`);
        }
        const apiUsers: ApiUser[] = await response.json();
        setAvailableUsers(
          apiUsers.map((apiUser) => ({
            id: apiUser.user_id,
            name: `${apiUser.given_name} ${apiUser.family_name}`.trim(),
            first_name: apiUser.given_name,
            last_name: apiUser.family_name,
            email: apiUser.email,
          })),
        );
      } catch (error) {
        console.error('[TeamMembersManager] Failed to fetch available users:', error);
        setAvailableUsersError(
          error instanceof Error ? error.message : 'Failed to load users',
        );
        setAvailableUsers([]);
      } finally {
        setAvailableUsersLoading(false);
      }
    };
    fetchAvailableUsers();
  }, []);

  const avatarStyles = useMemo(() => {
    const styles: Record<string, string> = { ...BASE_AVATAR_STYLES };
    if (currentUser?.id) styles[currentUser.id] = CURRENT_USER_AVATAR_STYLE;
    return styles;
  }, [currentUser?.id]);

  const getAvatarClasses = useCallback(
    (userId: string) =>
      avatarStyles[userId] ?? 'bg-bg-muted border-border-default text-text-secondary',
    [avatarStyles],
  );

  const ownerDropdownOptions = useMemo<DropdownOption[]>(() => {
    const ownerRole = roles.find((r) => r.role_name === PROJECT_OWNER_ROLE);
    return ownerRole
      ? [toDropdownOption(ownerRole)]
      : [{ id: 'project-owner', label: PROJECT_OWNER_ROLE, value: PROJECT_OWNER_ROLE }];
  }, [roles]);

  const assignableDropdownOptions = useMemo<DropdownOption[]>(
    () => assignableRoles.map(toDropdownOption),
    [assignableRoles],
  );

  const [query, setQuery] = useState('');
  const [showAddUsers, setShowAddUsers] = useState(false);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const inputId = useId();

  // Default to current user as Project Owner when no initial list given.
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>(() => {
    if (initialMembers !== undefined && initialMembers.length > 0) return initialMembers;
  // Use controlled mode whenever initialMembers is provided (including an empty array).
  const isControlled = initialMembers !== undefined;
  const [internalMembers, setInternalMembers] = useState<TeamMember[]>(() => {
    const fullName = currentUser?.name ?? 'Current User';
    const [firstName = '', ...rest] = fullName.trim().split(/\s+/);
    return [
      {
        id: currentUser?.id ?? 'current-user',
        name: fullName,
        first_name: firstName,
        last_name: rest.join(' '),
        email: currentUser?.email,
        role: PROJECT_OWNER_ROLE,
      },
    ];
  });

  const teamMembers = isControlled ? initialMembers : internalMembers;
  const setTeamMembers = useCallback(
    (nextMembers: TeamMember[]) => {
      if (!isControlled) {
        setInternalMembers(nextMembers);
      }
    },
    [isControlled]
  );

  const filteredAvailableUsers = useMemo(() => {
    const term = query.trim().toLowerCase();
    const teamMemberIds = new Set(teamMembers.map((m) => m.id));
    const available = availableUsers.filter((u) => !teamMemberIds.has(u.id));
    if (!term) return available;
    return available.filter(
      (user) =>
        user.name.toLowerCase().includes(term) ||
        user.email?.toLowerCase().includes(term),
    );
  }, [query, teamMembers, availableUsers]);

  const updateMembers = useCallback(
    (updater: (prev: TeamMember[]) => TeamMember[]) => {
      setTeamMembers((prev) => {
        const next = updater(prev);
        onMembersChange?.(next);
        return next;
      });
    },
    [onMembersChange],
  );

  // Role changes are persisted as part of the parent's project save (PUT
  // /v1/projects/{id}) via the team_members payload — no per-change POST.

  const handleRoleChange = (memberId: string, newRole: TeamMemberRole) => {
    if (!canManageMembers) return;
    const member = teamMembers.find((m) => m.id === memberId);
    if (!member || isOwnerRole(member.role) || isOwnerRole(newRole) || member.role === newRole) {
      return;
    }
    updateMembers((prev) =>
      prev.map((m) => (m.id === memberId ? { ...m, role: newRole } : m)),
    );
  };

  const handleAddSelectedUsers = () => {
    if (!canManageMembers) return;
    const usersToAdd: TeamMember[] = availableUsers
      .filter((u) => selectedUserIds.includes(u.id))
      .map((u) => ({
        id: u.id,
        name: u.name,
        first_name: u.first_name,
        last_name: u.last_name,
        email: u.email,
        role: DEFAULT_NEW_MEMBER_ROLE,
      }));
    updateMembers((prev) => [...prev, ...usersToAdd]);

    const updated = teamMembers.map((existingMember) =>
      existingMember.id === memberId ? { ...existingMember, role: newRole } : existingMember
    );
    setTeamMembers(updated);
    onMembersChange?.(updated);
  };

  const handleAddSelectedUsers = () => {
    const usersToAdd: TeamMember[] = availableUsers.filter((u) =>
      selectedUserIds.includes(u.id)
    ).map((u) => ({
      id: u.id,
      name: u.name,
      first_name: u.first_name,
      last_name: u.last_name,
      email: u.email,
      role: 'Reviewer' as TeamMemberRole,
    }));

    const updated = [...teamMembers, ...usersToAdd];
    setTeamMembers(updated);
    onMembersChange?.(updated);

    setSelectedUserIds([]);
    setQuery('');
    setShowAddUsers(false);
  };

  const toggleUserSelection = (id: string) =>
    setSelectedUserIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );

  const handleResetSearch = () => {
    setQuery('');
    setSelectedUserIds([]);
  };

  const handleRemoveMember = (memberId: string) => {
    if (!canManageMembers) return;
    updateMembers((prev) => prev.filter((m) => m.id !== memberId));
    const updated = teamMembers.filter((member) => member.id !== memberId);
    setTeamMembers(updated);
    onMembersChange?.(updated);
  };

  useEffect(() => {
    if (!showAddUsers) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowAddUsers(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowAddUsers(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [showAddUsers]);

  const ownerMembers = teamMembers.filter((m) => isOwnerRole(m.role));
  const nonOwnerMembers = teamMembers.filter((m) => !isOwnerRole(m.role));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-0.5">
        <h3 className="text-sm font-semibold text-[color:var(--color-text-primary)]">
          Team Members ({teamMembers.length})
        </h3>
        <p className="text-xs text-[color:var(--color-text-secondary)]">
          List of team members to review and collaborate in this project
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <div className="text-xs font-semibold text-text-primary">Project Owner</div>
        {ownerMembers.map((member) => (
          <div
            key={member.id}
            className="flex items-center justify-between gap-4 rounded-lg border border-border-default bg-bg-default px-4 py-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full outline outline-1 outline-offset-[-1px] text-xs font-medium ${getAvatarClasses(member.id)}`}
              >
                <span className="text-[color:var(--color-text-primary)]">
                  {getFirstInitial(member.name)}
                </span>
              </div>
              <div className="min-w-0 flex flex-col">
                <span className="text-sm font-semibold text-text-primary truncate">
                  {member.name}
                </span>
                <span className="text-xs text-text-secondary truncate">
                  {member.email || member.name.toLowerCase().replace(/\s+/g, '.')}
                </span>
              </div>
            </div>
            <div className="min-w-[120px] shrink-0">
              <Dropdown
                options={ownerDropdownOptions}
                size="sm"
                value={member.role || PROJECT_OWNER_ROLE}
                onChange={(value) => handleRoleChange(member.id, value as TeamMemberRole)}
                className="w-full"
                placeholder="Select role"
                disabled={true}
              />
            </div>
          </div>
        ))}
      </div>

      <div ref={dropdownRef} className="relative flex flex-col gap-2">
        {canManageMembers && (
          <>
            <label htmlFor={inputId} className="text-xs text-[color:var(--color-text-primary)]">
              Add Members
            </label>
            <div className="relative">
              <FiSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--color-text-tertiary)]" />
              <input
                id={inputId}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  if (event.target.value.trim() !== '') setShowAddUsers(true);
                }}
                onFocus={() => {
                  if (
                    query.trim() !== '' ||
                    (filteredAvailableUsers.length > 0 && !availableUsersLoading)
                  ) {
                    setShowAddUsers(true);
                  }
                }}
                placeholder="Search by name or email"
                aria-label="Add email or names"
                className="h-10 w-full rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-white)] pl-9 pr-3 text-sm text-[color:var(--color-text-primary)] placeholder:text-[color:var(--color-text-tertiary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-border-focus)]"
              />
            </div>
          </>
        )}

        {nonOwnerMembers.length > 0 && (
          <div className="flex flex-col gap-2">
            {nonOwnerMembers.map((member) => (
                <div
                  key={member.id}
                  className="flex items-center justify-between gap-4 rounded-lg border border-border-default bg-bg-default px-4 py-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full outline outline-1 outline-offset-[-1px] text-sm font-medium ${getAvatarClasses(member.id)}`}
                    >
                      <span className="text-[color:var(--color-text-primary)]">
                        {getFirstInitial(member.name)}
                      </span>
                    </div>
                    <div className="min-w-0 flex flex-col">
                      <span className="text-sm font-semibold text-[color:var(--color-text-primary)] truncate">
                        {member.name}
                      </span>
                      <span className="text-xs text-[color:var(--color-text-secondary)] truncate">
                        {member.email || member.name.toLowerCase().replace(/\s+/g, '.')}
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-4">
                    <div className="min-w-[120px]">
                      <Dropdown
                        options={assignableDropdownOptions}
                        size="sm"
                        value={member.role ?? ''}
                        onChange={(value) => handleRoleChange(member.id, value as TeamMemberRole)}
                        className="w-full"
                        placeholder="Select role"
                        disabled={!canManageMembers}
                      />
                    </div>
                    <button
                      type="button"
                      aria-label={`Calendar for ${member.name}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#75787a] transition-colors hover:bg-[#f3f4f6] hover:text-[#1b203c]"
                    >
                      <FiCalendar className="h-4 w-4" />
                    </button>
                    {canManageMembers && (
                      <button
                        type="button"
                        onClick={() => handleRemoveMember(member.id)}
                        aria-label={`Remove ${member.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#75787a] transition-colors hover:bg-[#f3f4f6] hover:text-[#dc2626]"
                      >
                        <FiTrash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
          </div>
        )}

        {showAddUsers && canManageMembers && (
          <div className="absolute top-full left-0 right-0 z-50 mt-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-white)] shadow-lg overflow-hidden">
            <div className="flex max-h-64 flex-col gap-1 overflow-y-auto p-2">
              {availableUsersLoading ? (
                <div className="py-3 text-center text-sm text-[color:var(--color-text-secondary)]">
                  Loading users...
                </div>
              ) : availableUsersError ? (
                <div className="py-3 text-center text-sm text-red-600">
                  Failed to load users: {availableUsersError}
                </div>
              ) : filteredAvailableUsers.length === 0 ? (
                <div className="py-3 text-center text-sm text-[color:var(--color-text-secondary)]">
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
                      className={`flex w-full items-center justify-between rounded-md border text-left transition-colors px-2 py-1.5 ${
                        isSelected
                          ? 'border-[var(--color-border-default)] bg-[var(--color-bg-muted)]'
                          : 'border-transparent bg-transparent hover:bg-[var(--color-bg-hover)]'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <div
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-full outline outline-1 outline-offset-[-1px] text-xs font-medium ${getAvatarClasses(user.id)}`}
                        >
                          <span className="text-[color:var(--color-text-primary)]">
                            {getFirstInitial(user.name)}
                          </span>
                        </div>
                        <span className="text-sm font-semibold text-text-primary">
                          {user.name},{' '}
                          <span className="font-normal">{user.email || 'no-email'}</span>
                        </span>
                      </span>
                      {isSelected && <FiCheck className="h-4 w-4 text-[var(--color-primary)]" />}
                    </button>
                  );
                })
              )}
            </div>
            <div className="flex justify-end gap-2 border-t border-[var(--color-border-default)] bg-[var(--color-bg-white)] px-2 py-2">
              <button
                type="button"
                onClick={handleResetSearch}
                className="px-3 py-1 text-sm text-[color:var(--color-text-secondary)] hover:text-[color:var(--color-text-primary)] transition-colors"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={handleAddSelectedUsers}
                disabled={selectedUserIds.length === 0}
                className="rounded bg-[var(--color-primary)] px-3 py-1 text-sm font-medium text-[color:var(--color-white)] hover:bg-[var(--color-primary-hover)] disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                Add
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default TeamMembersManager;
