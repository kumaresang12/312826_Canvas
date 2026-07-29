/**
 * RBAC API — thin wrapper around the Control Plane my-access endpoint.
 *
 * GET /v1/workspaces/{workspaceId}/my-access
 * Returns the caller's roles and scopes for a given workspace.
 */

import { authFetch } from './auth-fetch';
import { getConfig } from '../config/runtime';

const CP_API_BASE_URL = getConfig('VITE_CP_API_BASE_URL').trim().replace(/\/$/, '');

export interface MyAccessRole {
  role_id: string;
  role_name: string;
}

export interface MyAccessScopes {
  /** Scopes that control Canvas (construct-ui / web) affordances. */
  construct?: string[];
  /** Scopes that control Control Plane affordances. */
  control_plane?: string[];
}

export interface MyAccessResponse {
  user_roles: MyAccessRole[];
  scopes: MyAccessScopes;
}

function getMyAccessUrl(workspaceId: string): string {
  if (!CP_API_BASE_URL) {
    throw new Error('Missing VITE_CP_API_BASE_URL for /v1/workspaces/my-access');
  }
  return `${CP_API_BASE_URL}/v1/workspaces/${encodeURIComponent(workspaceId)}/my-access`;
}

/**
 * Fetch the current user's roles and scopes for the given workspace.
 * Throws on network errors or non-2xx responses.
 */
export async function fetchMyAccess(workspaceId: string): Promise<MyAccessResponse> {
  const response = await authFetch(getMyAccessUrl(workspaceId), {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      // Do not trigger a full-page SSO redirect on 401/403 for this
      // non-critical side-request; the caller decides how to handle denial.
      'X-Skip-Sso-Redirect': '1',
    },
  });

  if (!response.ok) {
    throw new Error(`my-access fetch failed: ${response.status}`);
  }

  return (await response.json()) as MyAccessResponse;
}
