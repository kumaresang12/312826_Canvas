/**
 * Session-scoped workspaces cache for the header tenant/workspace menu.
 * Fetched once after login via Control Plane GET /v1/workspaces/my.
 *
 * Product API helper only — UI lives in TenantWorkspaceMenu (@riai/canvas-ui Dropdown).
 */

export interface TenantMenuItem {
  id: string;
  label: string;
  section: 'tenant' | 'workspace';
}

interface WorkspacesMyResponse {
  workspaces?: Array<{
    id?: string;
    name?: string;
    workspace_type?: string;
  }>;
}

let cachedWorkspaces: TenantMenuItem[] | null = null;
let inflight: Promise<TenantMenuItem[]> | null = null;
let fetchFailed = false;

export function normalizeWorkspaceMenuItems(
  payload: WorkspacesMyResponse,
): TenantMenuItem[] {
  const workspaces = Array.isArray(payload.workspaces) ? payload.workspaces : [];

  return workspaces
    .map((workspace) => {
      const name = typeof workspace.name === 'string' ? workspace.name.trim() : '';
      const id = typeof workspace.id === 'string' ? workspace.id.trim() : '';
      const workspaceType =
        typeof workspace.workspace_type === 'string'
          ? workspace.workspace_type.trim().toLowerCase()
          : '';

      if (!name || !id) return null;
      if (workspaceType !== 'tenant' && workspaceType !== 'workspace') return null;

      return {
        id,
        label: name,
        section: workspaceType,
      } satisfies TenantMenuItem;
    })
    .filter((item): item is TenantMenuItem => item !== null);
}

export function getCachedWorkspaces(): TenantMenuItem[] | null {
  return cachedWorkspaces;
}

export function didWorkspacesFetchFail(): boolean {
  return fetchFailed;
}

/** Fetch /v1/workspaces/my once per session (cache + in-flight dedupe). */
export function fetchWorkspacesOnce(
  fetchFn: (url: string) => Promise<Response>,
  url: string,
): Promise<TenantMenuItem[]> {
  if (cachedWorkspaces) {
    return Promise.resolve(cachedWorkspaces);
  }

  if (fetchFailed) {
    return Promise.reject(new Error('Failed to load workspaces'));
  }

  if (inflight) {
    return inflight;
  }

  inflight = fetchFn(url)
    .then((response) => {
      if (!response.ok) {
        throw new Error(`/v1/workspaces/my responded with ${response.status}`);
      }
      return response.json() as Promise<WorkspacesMyResponse>;
    })
    .then((payload) => {
      cachedWorkspaces = normalizeWorkspaceMenuItems(payload);
      return cachedWorkspaces;
    })
    .catch((err) => {
      fetchFailed = true;
      console.warn('[WorkspacesService] /v1/workspaces/my failed, will not retry:', err);
      throw err;
    })
    .finally(() => {
      inflight = null;
    });

  return inflight;
}

/** Clear cache on logout so the next session refetches. */
export function clearCachedWorkspaces(): void {
  cachedWorkspaces = null;
  inflight = null;
  fetchFailed = false;
}
