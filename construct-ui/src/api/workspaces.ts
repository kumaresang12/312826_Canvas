/**
 * Workspace/Tenant API client
 */

function getControlPlaneApiUrl(): string {
  const cfg = (globalThis as { __CANVAS_CONFIG__?: Record<string, string> }).__CANVAS_CONFIG__ ?? {};
  const raw = cfg.VITE_CP_API_BASE_URL ?? import.meta.env.VITE_CP_API_BASE_URL ?? '';
  return String(raw).replace(/\/$/, '');
}

export interface WorkspaceItem {
  id: string;
  name: string;
  description: string;
  workspace_type: 'tenant' | 'workspace';
  status: 'active' | 'inactive';
  owners: string[];
  created_at: string;
}

export interface WorkspacesResponse {
  workspaces: WorkspaceItem[];
}

/**
 * Fetch user's workspaces and tenants from Control Plane
 */
export async function fetchMyWorkspaces(): Promise<WorkspacesResponse> {
  const apiUrl = getControlPlaneApiUrl();
  if (!apiUrl) {
    console.warn('[Workspaces] VITE_CP_API_BASE_URL not configured; returning empty list');
    return { workspaces: [] };
  }

  const response = await fetch(`${apiUrl}/v1/workspaces/my`, {
    method: 'GET',
    credentials: 'include',
    headers: {
      'X-Skip-Sso-Redirect': '1',
    },
  });

  if (!response.ok) {
    console.error(
      `[Workspaces] GET /v1/workspaces/my failed: ${response.status}`,
    );
    throw new Error(`GET /v1/workspaces/my failed: ${response.status}`);
  }

  return response.json();
}
