/**
 * useProjectPermissions — derive the current user's RBAC role and permissions
 * from a project's team_members list.
 *
 * Uses the `capabilities` field when available (backend-evaluated), otherwise
 * falls back to normalised role name matching.
 */

import { useMemo } from 'react';
import { useAuth } from '../auth/hooks/useAuth';
import type { GetProjectResponse, GetProjectTeamMember } from '../api/session-api';
import { normalizeProjectRbacRole, type ProjectRbacRole } from '../api/rbac-api';

export interface ProjectPermissions {
  /** RBAC role of the current user on this project, or null if not a member. */
  currentRole: ProjectRbacRole | null;
  isOwner: boolean;
  isEditor: boolean;
  isMember: boolean;
  /** Can edit project metadata (Owner and Editor). */
  canEdit: boolean;
  /** Can add / remove team members and change roles (Owner and Editor). */
  canManageMembers: boolean;
  /** Can archive the project (Owner only). */
  canArchive: boolean;
  /** Can delete the project (Owner only). */
  canDelete: boolean;
  /** Can rename the project (Owner and Editor). */
  canRename: boolean;
  /** Whether any project permissions have been determined. */
  resolved: boolean;
}

function capabilityFromMember(member: GetProjectTeamMember, key: string): boolean | null {
  const caps = (member as { capabilities?: Record<string, boolean> | null }).capabilities;
  if (!caps || typeof caps !== 'object') return null;
  return caps[key] ?? null;
}

function derivePermissionsFromRole(role: ProjectRbacRole | null): Omit<ProjectPermissions, 'currentRole' | 'resolved'> {
  switch (role) {
    case 'Owner':
      return {
        isOwner: true,
        isEditor: false,
        isMember: false,
        canEdit: true,
        canManageMembers: true,
        canArchive: true,
        canDelete: true,
        canRename: true,
      };
    case 'Editor':
      return {
        isOwner: false,
        isEditor: true,
        isMember: false,
        canEdit: true,
        canManageMembers: true,
        canArchive: false,
        canDelete: false,
        canRename: true,
      };
    case 'Member':
      return {
        isOwner: false,
        isEditor: false,
        isMember: true,
        canEdit: false,
        canManageMembers: false,
        canArchive: false,
        canDelete: false,
        canRename: false,
      };
    default:
      return {
        isOwner: false,
        isEditor: false,
        isMember: false,
        canEdit: false,
        canManageMembers: false,
        canArchive: false,
        canDelete: false,
        canRename: false,
      };
  }
}

/**
 * Determine the current user's project permissions.
 * @param project Project response (can be null while loading)
 */
export function useProjectPermissions(
  project: GetProjectResponse | null | undefined,
): ProjectPermissions {
  const { user } = useAuth();

  return useMemo<ProjectPermissions>(() => {
    if (!project || !user?.id) {
      return { currentRole: null, resolved: false, ...derivePermissionsFromRole(null) };
    }

    const members: GetProjectTeamMember[] = project.team_members ?? [];
    const currentMember = members.find((m) => {
      const memberId = (m.id ?? (m as { user_id?: string }).user_id ?? '').toString();
      return memberId === user.id;
    });

    if (!currentMember) {
      return { currentRole: null, resolved: true, ...derivePermissionsFromRole(null) };
    }

    // Prefer backend-evaluated capabilities when present
    const backendCanEdit = capabilityFromMember(currentMember, 'edit_metadata');
    const backendCanManage = capabilityFromMember(currentMember, 'manage_members');
    const backendCanArchive = capabilityFromMember(currentMember, 'archive_project');
    const backendCanDelete = capabilityFromMember(currentMember, 'delete_project');

    const currentRole = normalizeProjectRbacRole(currentMember.role);
    const roleDerived = derivePermissionsFromRole(currentRole);

    return {
      currentRole,
      resolved: true,
      isOwner: currentRole === 'Owner',
      isEditor: currentRole === 'Editor',
      isMember: currentRole === 'Member',
      canEdit: backendCanEdit ?? roleDerived.canEdit,
      canManageMembers: backendCanManage ?? roleDerived.canManageMembers,
      canArchive: backendCanArchive ?? roleDerived.canArchive,
      canDelete: backendCanDelete ?? roleDerived.canDelete,
      canRename: backendCanEdit ?? roleDerived.canRename,
    };
  }, [project, user?.id]);
}
