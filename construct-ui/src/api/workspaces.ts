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
 * Get Canvas BFF API base URL from environment configuration.
 * Reads from global canvas config or Vite environment.
 */
function getApiBaseUrl(): string {
  const cfg = (globalThis as { __CANVAS_CONFIG__?: Record<string, string> }).__CANVAS_CONFIG__ ?? {};
  const raw = cfg.VITE_CANVAS_API_URL ?? import.meta.env.VITE_CANVAS_API_URL ?? '';
  return String(raw).replace(/\/$/, '');
}

/**
 * Fetch user's workspaces and tenants from the Canvas shell BFF.
 * The BFF endpoint proxies Control Plane API with proper server-side credentials.
 */
export async function fetchMyWorkspaces(): Promise<WorkspacesResponse> {
  try {
    const baseUrl = getApiBaseUrl();
    if (!baseUrl) {
      console.warn('[Workspaces] Canvas API base URL not configured; returning empty list');
      return { workspaces: [] };
    }

    const url = `${baseUrl}/v1/workspaces/my`;
    const response = await fetch(url, {
      method: 'GET',
      credentials: 'include',
      headers: {
        'Accept': 'application/json',
      },
    });

    if (!response.ok) {
      if (response.status === 404) {
        console.warn(`[Workspaces] BFF endpoint not found (${url}); returning empty list`);
        return { workspaces: [] };
      }
      console.error(
        `[Workspaces] GET ${url} failed with status ${response.status}`,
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
