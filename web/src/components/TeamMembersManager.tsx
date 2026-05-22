import { Dropdown, type DropdownOption, IconButton, Input } from '@reinvention-ai/canvas-core';
import type { FC } from 'react';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { FiCalendar, FiCheck, FiSearch, FiTrash2 } from 'react-icons/fi';
import { IoFilter } from 'react-icons/io5';

import { useGetProjectRoles, type GetProjectRoleOption } from '../api/session-api';
import { useAuth } from '../auth/hooks/useAuth';
import { authFetch } from '../api/auth-fetch';
import { getConfig } from '../config/runtime';
import type { StrategyFlowStepUser } from '../utils/journeyFlowTypes';
import {
  filterAssignableProjectRoles,
  isOwnerRole,
  normalizeProjectRole,
  type ProjectCapabilities,
  type ProjectRoleName,
} from '../utils/projectRbac';

export type TeamMemberRole = ProjectRoleName;

export interface TeamMember extends StrategyFlowStepUser {
  first_name: string;
  last_name: string;
  role?: TeamMemberRole;
  role_id?: string | null;
  email?: string;
  capabilities?: ProjectCapabilities | null;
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

const DEFAULT_PROJECT_ROLE_OPTIONS: DropdownOption[] = [
  { id: 'project-owner', label: 'Owner', value: 'Owner' },
  { id: 'project-editor', label: 'Editor', value: 'Editor' },
  { id: 'project-member', label: 'Member', value: 'Member' },
];

type ProjectRoleIdMap = Partial<Record<ProjectRoleName, string>>;

function mapRoleOptionsToDropdown(options: GetProjectRoleOption[]): DropdownOption[] {
  const mapped: DropdownOption[] = [];
  const seen = new Set<string>();

  options.forEach((option) => {
    const normalized = normalizeProjectRole(option.role_name);
    if (!normalized) return;
    const key = normalized.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    mapped.push({
      id: option.role_id || key,
      label: normalized,
      value: normalized,
    });
  });

  return mapped;
}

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
  canManageMembers?: boolean;
    userRole?: ProjectRoleName;
}

  export type MemberManagementPermission = 'owner' | 'editor' | 'member' | 'none';

const TeamMembersManager: FC<TeamMembersManagerProps> = ({
  initialMembers,
  onMembersChange,
  variant = 'default',
  canManageMembers = true,
  userRole = 'Member',
}) => {
  const { user: currentUser } = useAuth();
  const getProjectRoles = useGetProjectRoles();

  /**
   * Determine user's permission level for team member management
   * - Owner: Full control
   * - Editor: Can manage others except themselves
   * - Member/undefined: Read-only view
   */
  const getPermissionLevel = (): MemberManagementPermission => {
    if (!canManageMembers) return 'none';
    const normalized = normalizeProjectRole(userRole);
    if (isOwnerRole(normalized)) return 'owner';
    if (normalized === 'Editor') return 'editor';
    if (!normalized && canManageMembers) return 'editor';
    return 'member';
  };

  const permissionLevel = getPermissionLevel();
  const canAddMembers = permissionLevel === 'owner' || permissionLevel === 'editor';
  const canRemoveMembers = permissionLevel === 'owner' || permissionLevel === 'editor';
  const canModifyRoles = permissionLevel === 'owner' || permissionLevel === 'editor';
  const isReadOnly = permissionLevel === 'member' || permissionLevel === 'none';

  /**
   * Check if user can modify a specific member
   * - Owners can modify anyone
   * - Editors cannot modify themselves
   */
  const canModifyMember = (memberId: string): boolean => {
    if (permissionLevel === 'owner') return true;
    if (permissionLevel === 'editor') return memberId !== currentUser?.id;
    return false;
  };

  const [availableUsers, setAvailableUsers] = useState<TeamMember[]>([]);
  const [availableUsersLoading, setAvailableUsersLoading] = useState(false);
  const [availableUsersError, setAvailableUsersError] = useState<string | null>(null);
  const [projectRoleOptions, setProjectRoleOptions] = useState<DropdownOption[]>(
    DEFAULT_PROJECT_ROLE_OPTIONS
  );
  const [projectRoleIdMap, setProjectRoleIdMap] = useState<ProjectRoleIdMap>({});

  useEffect(() => {
    let cancelled = false;

    getProjectRoles()
      .then((roles) => {
        if (cancelled) return;
        const roleIdMap: ProjectRoleIdMap = {};
        roles.forEach((option) => {
          const normalized = normalizeProjectRole(option.role_name);
          if (!normalized || !option.role_id) return;
          roleIdMap[normalized] = option.role_id;
        });
        setProjectRoleIdMap(roleIdMap);

        const mapped = mapRoleOptionsToDropdown(roles);
        if (mapped.length > 0) {
          setProjectRoleOptions(mapped);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          console.warn('[TeamMembersManager] Failed to fetch project roles, using defaults', error);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [getProjectRoles]);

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
      role: 'Owner',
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

  const normalizedTeamMembers = useMemo(
    () =>
      teamMembers.map((member) => ({
        ...member,
        role: normalizeProjectRole(member.role) ?? member.role,
      })),
    [teamMembers]
  );

  const filteredAvailableUsers = useMemo(() => {
    const term = query.trim().toLowerCase();
    const teamMemberIds = new Set(normalizedTeamMembers.map((m) => m.id));

    // Filter out users already in team
    const available = availableUsers.filter((u) => !teamMemberIds.has(u.id));

    if (!term) return available;
    return available.filter(
      (user) => user.name.toLowerCase().includes(term) || user.email?.toLowerCase().includes(term)
    );
  }, [query, normalizedTeamMembers, availableUsers]);

  const handleRoleChange = (memberId: string, newRole: TeamMemberRole) => {
     if (!canModifyRoles || !canModifyMember(memberId)) return;
    // Ownership transfer is handled explicitly outside inline member edits.
    if (isOwnerRole(newRole)) return;

    const resolveRoleId = (
      role: TeamMemberRole | undefined,
      fallbackRoleId?: string | null,
      keepFallback = false
    ): string | null => {
      if (!role) return fallbackRoleId ?? null;
      const mappedRoleId = projectRoleIdMap[role];
      if (mappedRoleId) return mappedRoleId;
      if (keepFallback) return fallbackRoleId ?? null;
      return null;
    };

    const member = normalizedTeamMembers.find((m) => m.id === memberId);
    if (isOwnerRole(member?.role)) {
      return;
    }

    const updated = normalizedTeamMembers.map((existingMember) =>
      existingMember.id === memberId
        ? {
            ...existingMember,
            role: newRole,
            role_id: resolveRoleId(newRole, existingMember.role_id, existingMember.role === newRole),
          }
        : {
            ...existingMember,
            role_id: resolveRoleId(existingMember.role, existingMember.role_id, true),
          }
    );
    setTeamMembers(updated);
    onMembersChange?.(updated);
  };

  const handleAddSelectedUsers = () => {
     if (!canAddMembers) return;
    const nonOwnerRoleValues = filterAssignableProjectRoles(
      projectRoleOptions.map((option) => option.value as TeamMemberRole)
    );
    const defaultRole = (nonOwnerRoleValues.find((role) => role === 'Member') ??
      nonOwnerRoleValues[0] ??
      'Member') as TeamMemberRole;
    const defaultRoleId = projectRoleIdMap[defaultRole] ?? null;

    const usersToAdd: TeamMember[] = availableUsers.filter((u) =>
      selectedUserIds.includes(u.id)
    ).map((u) => ({
      id: u.id,
      name: u.name,
      first_name: u.first_name,
      last_name: u.last_name,
      email: u.email,
      role: defaultRole,
      role_id: defaultRoleId,
    }));

    const updated = [...normalizedTeamMembers, ...usersToAdd];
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
     if (!canRemoveMembers || !canModifyMember(memberId)) return;
    const updated = normalizedTeamMembers.filter((member) => member.id !== memberId);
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
  const visibleMembers = normalizedTeamMembers;
  const ownerMembers = visibleMembers.filter((m) => isOwnerRole(m.role));
  const nonOwnerMembers = visibleMembers.filter((m) => !isOwnerRole(m.role));
  const ownerRoleOption = projectRoleOptions.find((option) => isOwnerRole(option.value));
  const nonOwnerRoleOptions = projectRoleOptions.filter((option) => !isOwnerRole(option.value));

  return (
    <div className={isProjectVariant ? 'flex flex-col gap-4' : 'flex flex-col gap-spacing-md'}>
      {isProjectVariant && (
        <div className="flex flex-col gap-0.5">
          <h3 className="text-sm font-semibold text-[color:var(--color-text-primary)]">
            Team Members ({visibleMembers.length})
          </h3>
          <p className="text-xs text-[color:var(--color-text-secondary)]">
              {isReadOnly
                ? 'View team members collaborating in this project'
                : 'List of team members to review and collaborate in this project'}
          </p>
        </div>
      )}

      {isProjectVariant && (
        <div className="flex flex-col gap-2">
          <div className="text-xs font-semibold text-text-primary">Owner</div>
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
                  options={ownerRoleOption ? [ownerRoleOption] : []}
                  size="sm"
                  value={member.role || 'Owner'}
                  onChange={(value) => handleRoleChange(member.id, value as TeamMemberRole)}
                  className="w-full"
                  placeholder="Select role"
                   disabled={isReadOnly}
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
                  disabled={!canAddMembers}
              />
            </div>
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
                  disabled={!canAddMembers}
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
                        <Dropdown
                          options={nonOwnerRoleOptions}
                          size="sm"
                          value={member.role ?? ''}
                          onChange={(value) => handleRoleChange(member.id, value as TeamMemberRole)}
                          className="w-full"
                          placeholder="Select role"
                           disabled={!canModifyRoles || !canModifyMember(member.id)}
                        />
                      </div>
                      <button
                        type="button"
                        aria-label={`Calendar for ${member.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#75787a] transition-colors hover:bg-[#f3f4f6] hover:text-[#1b203c]"
                      >
                        <FiCalendar className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveMember(member.id)}
                        aria-label={`Remove ${member.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#75787a] transition-colors hover:bg-[#f3f4f6] hover:text-[#dc2626] disabled:opacity-50 disabled:cursor-not-allowed"
                         disabled={!canRemoveMembers || !canModifyMember(member.id)}
                      >
                        <FiTrash2 className="h-4 w-4" />
                      </button>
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
                        options={nonOwnerRoleOptions}
                        value={member.role || 'Member'}
                        onChange={(value) => handleRoleChange(member.id, value as TeamMemberRole)}
                        className="w-full"
                        placeholder="Select role"
                         disabled={!canModifyRoles || !canModifyMember(member.id)}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveMember(member.id)}
                      className="text-text-secondary hover:text-text-primary transition-colors text-lg leading-none disabled:opacity-50 disabled:cursor-not-allowed"
                      aria-label={`Remove ${member.name}`}
                       disabled={!canRemoveMembers || !canModifyMember(member.id)}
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
          {showAddUsers && canAddMembers && (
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
                  options={ownerRoleOption ? [ownerRoleOption] : []}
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
      )}
    </div>
  );
};

export default TeamMembersManager;
