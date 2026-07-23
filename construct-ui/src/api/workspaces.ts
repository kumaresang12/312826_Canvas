/**
 * Workspace/Tenant API client via BFF
 * 
 * Calls the Canvas shell's BFF endpoint which proxies Control Plane.
 * This keeps API credentials server-side and follows Canvas BFF cookie auth pattern.
 */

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
 * Fetch user's workspaces and tenants from the Canvas shell BFF.
 * The BFF endpoint proxies Control Plane API with proper server-side credentials.
 */
export async function fetchMyWorkspaces(): Promise<WorkspacesResponse> {
  try {
    const response = await fetch('/riai/api/workspaces/my', {
      method: 'GET',
      credentials: 'include',
      headers: {
        'Accept': 'application/json',
      },
    });

    if (!response.ok) {
      if (response.status === 404) {
        console.warn('[Workspaces] BFF endpoint not available; returning empty list');
        return { workspaces: [] };
      }
      console.error(
        `[Workspaces] GET /riai/api/workspaces/my failed: ${response.status}`,
      );
      throw new Error(`Workspaces API failed: ${response.status}`);
    }

    return response.json();
  } catch (error) {
    console.error('[Workspaces] Failed to fetch workspaces:', error);
    // Gracefully return empty array on any error
    return { workspaces: [] };
  }
}
