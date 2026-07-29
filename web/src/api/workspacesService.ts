/**
 * Global workspaces service - stores workspaces fetched after login.
 * These are fetched only ONCE when user authenticates, not on every page navigation.
 */

export interface TenantMenuItem {
  id: string;
  label: string;
  section: "tenant" | "workspace";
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
let fetchAttempted = false;
let fetchError: string | null = null;

/**
 * Normalize and validate workspaces from API response
 */
export function normalizeWorkspaceMenuItems(payload: WorkspacesMyResponse): TenantMenuItem[] {
  const workspaces = Array.isArray(payload.workspaces) ? payload.workspaces : [];

  const normalized = workspaces
    .map((workspace) => {
      const name = typeof workspace.name === "string" ? workspace.name.trim() : "";
      const id = typeof workspace.id === "string" ? workspace.id.trim() : "";
      const workspaceType =
        typeof workspace.workspace_type === "string"
          ? workspace.workspace_type.trim().toLowerCase()
          : "";

      if (!name || !id) return null;
      if (workspaceType !== "tenant" && workspaceType !== "workspace") return null;

      return {
        id,
        label: name,
        section: workspaceType,
      } as TenantMenuItem;
    })
    .filter((item): item is TenantMenuItem => item !== null);

  return normalized;
}

/**
 * Get cached workspaces without making API call.
 */
export function getCachedWorkspaces(): TenantMenuItem[] | null {
  return cachedWorkspaces;
}

/**
 * Get the error message from the last failed fetch, if any.
 */
export function getWorkspacesFetchError(): string | null {
  return fetchError;
}

/**
 * Fetch /v1/workspaces/my exactly once per session.
 * - If already cached, returns the cache immediately.
 * - If a request is already in-flight, returns the same promise (no duplicate call).
 * - Subsequent calls after the first success always return the cache.
 */
export function fetchWorkspacesOnce(fetchFn: (url: string) => Promise<Response>, url: string): Promise<TenantMenuItem[]> {
  // Already cached — return immediately
  if (cachedWorkspaces) {
    return Promise.resolve(cachedWorkspaces);
  }

  // Already tried once (failed) — don't retry on every page navigation
  if (fetchAttempted) {
    return Promise.resolve([]);
  }
  // Request already in-flight — share the same promise, no second call
  if (inflight) {
    return inflight;
  }

  fetchAttempted = true;
  inflight = fetchFn(url)
    .then((response) => {
      if (!response.ok) {
        throw new Error(`/v1/workspaces/my failed: ${response.status}`);
      }
      return response.json() as Promise<WorkspacesMyResponse>;
    })
    .then((payload) => {
      cachedWorkspaces = normalizeWorkspaceMenuItems(payload);
      return cachedWorkspaces;
    })
    .catch((err) => {
      fetchError = err instanceof Error ? err.message : 'Failed to load workspaces';
      console.warn('[WorkspacesService] /v1/workspaces/my failed, will not retry:', err);
      cachedWorkspaces = [];
      return [] as TenantMenuItem[];
    })
    .finally(() => {
      inflight = null;
    });

  return inflight;
}

/**
 * Clear workspaces cache on logout.
 */
export function clearCachedWorkspaces(): void {
  cachedWorkspaces = null;
  inflight = null;
  fetchAttempted = false;
  fetchError = null;
}
