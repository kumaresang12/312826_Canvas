import { Dropdown, type DropdownOption, IconButton, Input } from '@reinvention-ai/canvas-core';
import type { FC } from 'react';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { FiCalendar, FiCheck, FiSearch, FiTrash2 } from 'react-icons/fi';
import { IoFilter } from 'react-icons/io5';

import { useAuth } from '../auth/hooks/useAuth';
import { authFetch } from '../api/auth-fetch';
import { getConfig } from '../config/runtime';
import type { StrategyFlowStepUser } from '../utils/journeyFlowTypes';
import type { RbacRoleOption, ProjectRbacRole } from '../api/rbac-api';
import { normalizeProjectRbacRole } from '../api/rbac-api';

export type TeamMemberRole =
  | 'Sub Journey Owner'
  | 'Journey Orchestrator'
  | 'Step Owner'
  | 'Step Executor'
  | 'Reviewer';

export interface TeamMember extends StrategyFlowStepUser {
  first_name: string;
  last_name: string;
  role?: TeamMemberRole | string;
  /** RBAC role UUID — used for project-scoped role assignment. */
  role_id?: string;
  email?: string;
}

// API response interface for /v1/users
interface ApiUser {
  user_id: string;
  tenant_id: string;
  name: string;
  email: string;
  preferred_username: string;
  given_name: string;
  family_name: string;
  roles: string[];
  email_verified: boolean;
  region: string;
  created_at: string;
  updated_at: string;
}

const BASE_AVATAR_STYLES: Record<string, string> = {
  u1: 'bg-blue-100/30 outline-blue-400',
  u2: 'bg-pink-100/30 outline-pink-400',
  u3: 'bg-teal-100/30 outline-teal-400',
  u4: 'bg-pink-100/30 outline-pink-300',
  u5: 'bg-purple-100/30 outline-purple-300',
};

const CURRENT_USER_AVATAR_STYLE = 'bg-blue-100/30 outline-blue-400';

// Role options for dropdowns
const PROJECT_ROLE_OPTIONS: DropdownOption[] = [
  { id: 'sub-journey-owner', label: 'Sub Journey Owner', value: 'Sub Journey Owner' },
  { id: 'journey-orchestrator', label: 'Journey Orchestrator', value: 'Journey Orchestrator' },
  { id: 'step-owner', label: 'Step Owner', value: 'Step Owner' },
  { id: 'step-executor', label: 'Step Executor', value: 'Step Executor' },
  { id: 'reviewer', label: 'Reviewer', value: 'Reviewer' },
];

const OWNER_ROLE_OPTION: DropdownOption = PROJECT_ROLE_OPTIONS[0];

const NON_OWNER_ROLE_OPTIONS: DropdownOption[] = PROJECT_ROLE_OPTIONS;

const getInitials = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : (parts[0]?.[1] ?? '');
  return `${first}${last}`.toUpperCase();
};

const getFirstInitial = (name: string) => {
  const trimmed = name.trim();
  return trimmed ? trimmed[0].toUpperCase() : '';
};

interface TeamMembersManagerProps {
  initialMembers?: TeamMember[];
  onMembersChange?: (members: TeamMember[]) => void;
  variant?: 'default' | 'project';
  /** Available RBAC role options fetched from /v1/rbac/roles/options (project variant). */
  rbacRoleOptions?: RbacRoleOption[];
  /** Current user's RBAC role on this project. Controls add/remove/role-change permissions. */
  currentUserProjectRole?: ProjectRbacRole | null;
}

const TeamMembersManager: FC<TeamMembersManagerProps> = ({
  initialMembers,
  onMembersChange,
  variant = 'default',
  rbacRoleOptions,
  currentUserProjectRole,
}) => {
  const { user: currentUser } = useAuth();

  const [availableUsers, setAvailableUsers] = useState<TeamMember[]>([]);
  const [availableUsersLoading, setAvailableUsersLoading] = useState(false);
  const [availableUsersError, setAvailableUsersError] = useState<string | null>(null);

  // Fetch available users from API
  useEffect(() => {
    const fetchAvailableUsers = async () => {
      setAvailableUsersLoading(true);
      setAvailableUsersError(null);

      try {
        const apiBaseUrl = getConfig('VITE_API_BASE_URL');
        const response = await authFetch(`${apiBaseUrl}/v1/users`, {
          method: 'GET',
        });

        if (!response.ok) {
          throw new Error(`Failed to fetch users: ${response.status} ${response.statusText}`);
        }

        const apiUsers: ApiUser[] = await response.json();

        // Transform API response to TeamMember format
        const transformedUsers: TeamMember[] = apiUsers.map((apiUser) => ({
          id: apiUser.user_id,
          name: `${apiUser.given_name} ${apiUser.family_name}`.trim(),
          first_name: apiUser.given_name,
          last_name: apiUser.family_name,
          email: apiUser.email,
        }));

        setAvailableUsers(transformedUsers);
      } catch (error) {
        console.error('[TeamMembersManager] Failed to fetch available users:', error);
        const errorMessage = error instanceof Error ? error.message : 'Failed to load users';
        setAvailableUsersError(errorMessage);
        setAvailableUsers([]);
      } finally {
        setAvailableUsersLoading(false);
      }
    };

    fetchAvailableUsers();
  }, []);

  const avatarStyles = useMemo(() => {
    const styles: Record<string, string> = { ...BASE_AVATAR_STYLES };
    if (currentUser?.id) {
      styles[currentUser.id] = CURRENT_USER_AVATAR_STYLE;
    }
    return styles;
  }, [currentUser?.id]);

  const getAvatarClasses = useCallback(
    (userId: string) =>
      avatarStyles[userId] ?? 'bg-bg-muted border-border-default text-text-secondary',
    [avatarStyles]
  );

  const [query, setQuery] = useState('');
  const [showAddUsers, setShowAddUsers] = useState(false);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const inputId = useId();

  // Use controlled mode whenever initialMembers is provided (including an empty array).
  const isControlled = initialMembers !== undefined;
  const [internalMembers, setInternalMembers] = useState<TeamMember[]>(() => {
    const fullName = currentUser?.name ?? 'Current User';
    const nameParts = fullName.trim().split(/\s+/);
    const firstName = nameParts[0] ?? '';
    const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : '';

    const owner: TeamMember = {
      id: currentUser?.id ?? 'current-user',
      name: fullName,
      first_name: firstName,
      last_name: lastName,
      email: currentUser?.email,
      role: 'Sub Journey Owner',
    };

    return [owner];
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

    // Filter out users already in team
    const available = availableUsers.filter((u) => !teamMemberIds.has(u.id));

    if (!term) return available;
    return available.filter(
      (user) => user.name.toLowerCase().includes(term) || user.email?.toLowerCase().includes(term)
    );
  }, [query, teamMembers, availableUsers]);

  const handleRoleChange = (memberId: string, newRole: string) => {
    // Prevent changing the owner's role
    const member = teamMembers.find((m) => m.id === memberId);
    if (isMemberOwner(member as TeamMember)) {
      return;
    }

    // Find matching RBAC role_id when in project variant
    const matchedRoleId = isProjectVariant
      ? rbacRoleOptions?.find((r) => r.role_name === newRole)?.role_id
      : undefined;

    const updated = teamMembers.map((existingMember) =>
      existingMember.id === memberId
        ? { ...existingMember, role: newRole as TeamMemberRole, ...(matchedRoleId ? { role_id: matchedRoleId } : {}) }
        : existingMember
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
      // For project variant, default new members to Member RBAC role; otherwise Reviewer.
      role: (isProjectVariant ? defaultNewMemberRole : 'Reviewer') as TeamMemberRole,
      ...(isProjectVariant && defaultNewMemberRoleId ? { role_id: defaultNewMemberRoleId } : {}),
    }));

    const updated = [...teamMembers, ...usersToAdd];
    setTeamMembers(updated);
    onMembersChange?.(updated);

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
    const updated = teamMembers.filter((member) => member.id !== memberId);
    setTeamMembers(updated);
    onMembersChange?.(updated);
  };

  // Close add-users dropdown when clicking outside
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

  const isProjectVariant = variant === 'project';
  const visibleMembers = teamMembers;

  // For project variant: classify members by RBAC role; legacy "Sub Journey Owner" also maps to Owner.
  const isMemberOwner = (m: TeamMember) =>
    isProjectVariant
      ? normalizeProjectRbacRole(m.role) === 'Owner' || m.role === 'Sub Journey Owner'
      : m.role === 'Sub Journey Owner';

  const ownerMembers = visibleMembers.filter(isMemberOwner);
  const nonOwnerMembers = visibleMembers.filter((m) => !isMemberOwner(m));

  // Build RBAC dropdown options for non-owner members (Editor and Member only — Owner is not assignable).
  const rbacNonOwnerOptions: DropdownOption[] = useMemo(() => {
    if (!isProjectVariant || !rbacRoleOptions?.length) return [];
    return rbacRoleOptions
      .filter((r) => {
        const name = r.role_name.trim().toLowerCase();
        return name === 'editor' || name === 'member';
      })
      .map((r) => ({ id: r.role_id, label: r.role_name, value: r.role_name }));
  }, [isProjectVariant, rbacRoleOptions]);

  // When RBAC options are available for project variant, default new members to "Member" role.
  const defaultNewMemberRole = rbacNonOwnerOptions.find((o) => o.value.toLowerCase() === 'member')?.value ?? 'Reviewer';
  const defaultNewMemberRoleId = rbacRoleOptions?.find((r) => r.role_name.toLowerCase() === 'member')?.role_id;

  // Permission flags for project variant.
  const canManageMembers =
    !isProjectVariant ||
    currentUserProjectRole === 'Owner' ||
    currentUserProjectRole === 'Editor';
  const isReadOnly = isProjectVariant && currentUserProjectRole === 'Member';

  return (
    <div className={isProjectVariant ? 'flex flex-col gap-4' : 'flex flex-col gap-spacing-md'}>
      {isProjectVariant && (
        <div className="flex flex-col gap-0.5">
          <h3 className="text-sm font-semibold text-[color:var(--color-text-primary)]">
            Team Members ({visibleMembers.length})
          </h3>
          <p className="text-xs text-[color:var(--color-text-secondary)]">
            List of team members to review and collaborate in this project
          </p>
        </div>
      )}

      {isProjectVariant && (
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
                  options={[{ id: 'owner', label: 'Owner', value: 'Owner' }]}
                  size="sm"
                  value="Owner"
                  onChange={() => undefined}
                  className="w-full"
                  placeholder="Owner"
                  disabled={true}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Users Section */}
      <div
        ref={dropdownRef}
        className={
          isProjectVariant
            ? 'relative flex flex-col gap-2'
            : 'relative flex flex-col gap-spacing-sm'
        }
      >
        {isProjectVariant ? (
          <>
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
                  if (event.target.value.trim() !== '') {
                    setShowAddUsers(true);
                  }
                }}
                onFocus={() => {
                  if (query.trim() !== '' || (filteredAvailableUsers.length > 0 && !availableUsersLoading)) {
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
          </>
        ) : (
          <div className="flex items-end gap-spacing-sm">
            <div className="flex-1">
              <Input
                id={inputId}
                label="Add Members"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  if (event.target.value.trim() !== '') {
                    setShowAddUsers(true);
                  }
                }}
                onFocus={() => {
                  if (query.trim() !== '' || (filteredAvailableUsers.length > 0 && !availableUsersLoading)) {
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
        )}

        {/* Added Members (non-owners) shown below search */}
        {nonOwnerMembers.length > 0 && (
          <div
            className={isProjectVariant ? 'flex flex-col gap-2' : 'flex flex-col gap-spacing-xs'}
          >
            {nonOwnerMembers.map((member) => {
              if (isProjectVariant) {
                return (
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
                        {(() => {
                          // For project variant use RBAC options; Editor can't downgrade their own role to Member.
                          const dropdownOptions =
                            rbacNonOwnerOptions.length > 0 ? rbacNonOwnerOptions : PROJECT_ROLE_OPTIONS;
                          const isSelf = member.id === currentUser?.id;
                          const isEditorSelf = isSelf && currentUserProjectRole === 'Editor';
                          // Editor cannot change their own role (prevent self-demotion)
                          const roleIsLocked = !canManageMembers || isEditorSelf;
                          return (
                            <Dropdown
                              options={dropdownOptions}
                              size="sm"
                              value={member.role ?? ''}
                              onChange={(value) => handleRoleChange(member.id, value as TeamMemberRole)}
                              className="w-full"
                              placeholder="Select role"
                              disabled={roleIsLocked}
                            />
                          );
                        })()}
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
                );
              }

              return (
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
                        value={member.role || 'Reviewer'}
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
              );
            })}
          </div>
        )}

        {/* Available Users to Add */}
        {showAddUsers && (
          <div className="absolute top-full left-0 right-0 z-50 mt-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-white)] shadow-lg overflow-hidden">
            <div
              className={
                isProjectVariant
                  ? 'flex max-h-64 flex-col gap-1 overflow-y-auto p-2'
                  : 'flex flex-col gap-spacing-xs max-h-64 overflow-y-auto p-spacing-sm'
              }
            >
              {availableUsersLoading ? (
                <div
                  className={
                    isProjectVariant
                      ? 'py-3 text-center text-sm text-[color:var(--color-text-secondary)]'
                      : 'py-spacing-md text-center text-body-sm text-text-secondary'
                  }
                >
                  Loading users...
                </div>
              ) : availableUsersError ? (
                <div
                  className={
                    isProjectVariant
                      ? 'py-3 text-center text-sm text-red-600'
                      : 'py-spacing-md text-center text-body-sm text-red-600'
                  }
                >
                  Failed to load users: {availableUsersError}
                </div>
              ) : filteredAvailableUsers.length === 0 ? (
                <div
                  className={
                    isProjectVariant
                      ? 'py-3 text-center text-sm text-[color:var(--color-text-secondary)]'
                      : 'py-spacing-md text-center text-body-sm text-text-secondary'
                  }
                >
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
                      className={`flex w-full items-center justify-between rounded-md border text-left transition-colors ${
                        isProjectVariant ? 'px-2 py-1.5' : 'px-spacing-sm py-spacing-xs'
                      } ${
                        isSelected
                          ? 'border-[var(--color-border-default)] bg-[var(--color-bg-muted)]'
                          : 'border-transparent bg-transparent hover:bg-[var(--color-bg-hover)]'
                      }`}
                    >
                      <span
                        className={
                          isProjectVariant
                            ? 'flex items-center gap-2'
                            : 'flex items-center gap-spacing-sm'
                        }
                      >
                        {isProjectVariant ? (
                          <div
                            className={`inline-flex h-8 w-8 items-center justify-center rounded-full outline outline-1 outline-offset-[-1px] text-xs font-medium ${getAvatarClasses(user.id)}`}
                          >
                            <span className="text-[color:var(--color-text-primary)]">
                              {getFirstInitial(user.name)}
                            </span>
                          </div>
                        ) : (
                          <div
                            className={`w-6 h-6 px-1.5 rounded-xl outline outline-1 outline-offset-[-1px] inline-flex flex-col justify-center items-center gap-2 ${getAvatarClasses(user.id)}`}
                          >
                            <div className="justify-start text-indigo-950 text-[10px] font-normal font-['Graphik'] leading-5">
                              {getFirstInitial(user.name)}
                            </div>
                          </div>
                        )}
                        <div className="flex flex-col">
                          <span
                            className={
                              isProjectVariant
                                ? 'text-sm font-semibold text-text-primary'
                                : 'text-body-sm text-text-primary'
                            }
                          >
                            {user.name}, <span className="font-normal">{user.email || 'no-email'}</span>
                          </span>
                        </div>
                      </span>
                      {isSelected && <FiCheck className="h-4 w-4 text-[var(--color-primary)]" />}
                    </button>
                  );
                })
              )}
            </div>

            {/* Action Buttons */}
            <div
              className={
                isProjectVariant
                  ? 'flex justify-end gap-2 border-t border-[var(--color-border-default)] bg-[var(--color-bg-white)] px-2 py-2'
                  : 'flex justify-end gap-spacing-sm px-spacing-sm py-spacing-sm border-t border-border-default bg-bg-default'
              }
            >
              <button
                type="button"
                onClick={handleResetSearch}
                className={
                  isProjectVariant
                    ? 'px-3 py-1 text-sm text-[color:var(--color-text-secondary)] hover:text-[color:var(--color-text-primary)] transition-colors'
                    : 'px-spacing-md py-spacing-xs text-body-sm text-text-secondary hover:text-text-primary transition-colors'
                }
              >
                Reset
              </button>
              <button
                type="button"
                onClick={handleAddSelectedUsers}
                disabled={selectedUserIds.length === 0}
                className={
                  isProjectVariant
                    ? 'rounded bg-[var(--color-primary)] px-3 py-1 text-sm font-medium text-[color:var(--color-white)] hover:bg-[var(--color-primary-hover)] disabled:opacity-50 disabled:cursor-not-allowed transition-all'
                    : 'px-spacing-md py-spacing-xs rounded bg-accent-teal text-white text-body-sm font-medium hover:brightness-95 disabled:opacity-50 disabled:cursor-not-allowed transition-all'
                }
              >
                Add
              </button>
            </div>
          </div>
        )}
      </div>

      {!isProjectVariant && (
        <div className="flex flex-col gap-spacing-sm">
          {ownerMembers.map((member) => (
            <div
              key={member.id}
              className="flex items-center justify-between rounded-md border border-border-default bg-bg-default pl-[6px] pr-spacing-md py-[6px]"
            >
              <div className="flex items-center gap-spacing-sm">
                <div
                  className={`w-6 h-6 px-1.5 rounded-xl outline outline-1 outline-offset-[-1px] inline-flex flex-col justify-center items-center gap-2 ${getAvatarClasses(member.id)}`}
                >
                  <div className="justify-start text-indigo-950 text-[10px] font-normal font-['Graphik'] leading-5">
                    {getFirstInitial(member.name)}
                  </div>
                </div>
                <span className="text-body-md text-text-primary">{member.name}</span>
              </div>
              <div className="min-w-[140px]">
                <Dropdown
                  options={[OWNER_ROLE_OPTION]}
                  value={member.role || 'Sub Journey Owner'}
                  onChange={(value) => handleRoleChange(member.id, value as TeamMemberRole)}
                  className="w-full"
                  placeholder="Select role"
                  disabled={true}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default TeamMembersManager;
