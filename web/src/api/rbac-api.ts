/**
 * RBAC API - role options for project-scoped role assignment.
 * Uses /v1/projects/roles which is accessible to all authenticated users.
 */

import { authFetch } from './auth-fetch';
import { getConfig } from '../config/runtime';

export interface RbacRoleOption {
  role_id: string;
  role_name: string;
  description: string;
}

/** Canonical RBAC project roles */
export type ProjectRbacRole = 'Owner' | 'Editor' | 'Member';

/** Normalize any project role string to the canonical RBAC role. */
export function normalizeProjectRbacRole(role: string | null | undefined): ProjectRbacRole | null {
  if (!role) return null;
  const lower = role.trim().toLowerCase();
  if (lower === 'owner' || lower === 'project owner') return 'Owner';
  if (lower === 'editor' || lower === 'project editor') return 'Editor';
  if (lower === 'member' || lower === 'project member') return 'Member';
  return null;
}

/** Check whether a role string indicates "owner". */
export function isOwnerRole(role: string | null | undefined): boolean {
  return normalizeProjectRbacRole(role) === 'Owner';
}

/**
 * Fetch RBAC role options from /v1/projects/roles.
 */
export async function fetchRbacRoleOptions(_scopeType = 'project'): Promise<RbacRoleOption[]> {
  const apiBaseUrl = getConfig('VITE_API_BASE_URL');
  const url = `${apiBaseUrl}/v1/projects/roles`;

  const response = await authFetch(url, { method: 'GET' });
  if (!response.ok) {
    throw new Error(`Failed to fetch RBAC role options: ${response.status}`);
  }
  return response.json() as Promise<RbacRoleOption[]>;
}
