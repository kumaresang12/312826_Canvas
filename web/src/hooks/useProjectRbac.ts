/**
 * RBAC for project-scope.
 *
 * Public API:
 *   - useProjectRoles()                     // GET /v1/projects/roles, cached
 *   - getProjectCapabilitiesForUser(...)    // pick caps from team_members
 *   - getProjectRoleDisplayLabel(roleName)  // "Project Owner" → "Owner"
 *   - findProjectRoleId(roles, roleName)    // role_name → role_id (fuzzy)
 *
 * Per-project capabilities are NOT fetched from a dedicated endpoint — they
 * ride along inside each `team_members[]` entry on project responses. Read
 * them via `getProjectCapabilitiesForUser`.
 *
 * Role assignments are sent in the `team_members[].role_id` payload of
 * POST/PUT /v1/projects/* — no /v1/rbac/assignments call from the UI.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  useGetProjectRoles,
  type ProjectCapabilities,
  type ProjectRoleOption,
} from '../api/session-api';

// ── Constants ────────────────────────────────────────────────────────────

/** Canonical role names returned by GET /v1/projects/roles. */
export const PROJECT_ROLE_NAMES = {
  OWNER: 'Project Owner',
  EDITOR: 'Project Editor',
  MEMBER: 'Project Member',
} as const;

/** Short labels for dropdowns / chips. Stored role values stay canonical. */
const PROJECT_ROLE_DISPLAY_LABELS: Readonly<Record<string, string>> = {
  [PROJECT_ROLE_NAMES.OWNER]: 'Owner',
  [PROJECT_ROLE_NAMES.EDITOR]: 'Editor',
  [PROJECT_ROLE_NAMES.MEMBER]: 'Member',
};

const PROJECT_ROLE_DISPLAY_ORDER: Readonly<Record<string, number>> = {
  [PROJECT_ROLE_NAMES.OWNER]: 0,
  [PROJECT_ROLE_NAMES.EDITOR]: 1,
  [PROJECT_ROLE_NAMES.MEMBER]: 2,
};

const CANONICAL_PROJECT_ROLE_NAMES: ReadonlySet<string> = new Set(
  Object.values(PROJECT_ROLE_NAMES),
);

function toCanonicalProjectRoleName(roleName: string | undefined | null): string | null {
  const value = (roleName ?? '').trim();
  if (!value) return null;

  const lower = value.toLowerCase();
  if (lower.includes('owner')) return PROJECT_ROLE_NAMES.OWNER;
  if (lower.includes('editor')) return PROJECT_ROLE_NAMES.EDITOR;
  if (lower.includes('member') || lower.includes('viewer')) return PROJECT_ROLE_NAMES.MEMBER;
  return CANONICAL_PROJECT_ROLE_NAMES.has(value) ? value : null;
}

/**
 * UI fallback used when the backend response is missing a canonical role.
 * The dropdown still renders Owner/Editor/Member; `role_id` stays empty so
 * the save flow can't accidentally send a junk reference.
 */
const PROJECT_ROLE_FALLBACK: readonly ProjectRoleOption[] = [
  { role_id: '', role_name: PROJECT_ROLE_NAMES.OWNER, description: 'Owner role for project scope' },
  { role_id: '', role_name: PROJECT_ROLE_NAMES.EDITOR, description: 'Editor role for project scope' },
  { role_id: '', role_name: PROJECT_ROLE_NAMES.MEMBER, description: 'Member role for project scope' },
];

const EMPTY_PROJECT_CAPABILITIES: ProjectCapabilities = {
  view_metadata: false,
  edit_metadata: false,
  manage_members: false,
  archive_project: false,
  delete_project: false,
};

// ── Helpers ──────────────────────────────────────────────────────────────

export function getProjectRoleDisplayLabel(roleName: string | undefined | null): string {
  if (!roleName) return '';
  return PROJECT_ROLE_DISPLAY_LABELS[roleName] ?? roleName;
}

/**
 * Resolve a UI-side role string to a real `role_id`. Falls back through:
 *   1. exact role_name match
 *   2. case-insensitive role_name match
 *   3. canonical category (owner / editor / member) substring match
 *
 * Skips entries whose `role_id` is empty (fallback placeholders). Returns
 * `undefined` when no real `role_id` can be found.
 */
export function findProjectRoleId(
  roles: readonly ProjectRoleOption[],
  desiredRoleName: string | undefined | null,
): string | undefined {
  const trimmed = desiredRoleName?.trim();
  if (!trimmed) return undefined;

  const hasRealId = (r: ProjectRoleOption): boolean =>
    typeof r.role_id === 'string' && r.role_id.trim().length > 0;

  const exact = roles.find((r) => r.role_name === trimmed && hasRealId(r));
  if (exact) return exact.role_id;

  const lower = trimmed.toLowerCase();
  const ci = roles.find((r) => r.role_name?.toLowerCase() === lower && hasRealId(r));
  if (ci) return ci.role_id;

  const category = lower.includes('owner')
    ? 'owner'
    : lower.includes('editor')
      ? 'editor'
      : lower.includes('member') || lower.includes('viewer')
        ? 'member'
        : null;
  if (category) {
    const fuzzy = roles.find(
      (r) =>
        hasRealId(r) &&
        (
          r.role_name?.toLowerCase().includes(category) ||
          (category === 'member' && r.role_name?.toLowerCase().includes('viewer'))
        ),
    );
    if (fuzzy) return fuzzy.role_id;
  }
  return undefined;
}

/** Minimal shape of a team_members entry — accepts both list and detail rows. */
interface TeamMemberWithCapabilities {
  id?: string | null;
  user_id?: string | null;
  email?: string | null;
  role?: string | null;
  capabilities?: ProjectCapabilities | null;
}

const FULL_PROJECT_CAPABILITIES: ProjectCapabilities = {
  view_metadata: true,
  edit_metadata: true,
  manage_members: true,
  archive_project: true,
  delete_project: true,
};

const isOwnerRoleName = (role: string | null | undefined): boolean =>
  typeof role === 'string' && role.trim().toLowerCase().includes('owner');

/**
 * Return the current user's capabilities for a project, derived from its
 * `team_members[]` payload. Falls back to all-false caps when the user has
 * no entry on the project (AC8 — treat as no access). Matches by id/user_id
 * first, then email so legacy rows without a stable id still resolve.
 *
 * If the matched member's role is Owner, grant the full capability set even
 * when the backend response omits the per-member `capabilities` block —
 * Owner always has manage_members / edit_metadata / archive / delete by
 * RBAC seed, so the UI must not hide those affordances when the enrichment
 * payload is missing or stale.
 */
export function getProjectCapabilitiesForUser(
  teamMembers: readonly TeamMemberWithCapabilities[] | null | undefined,
  user: { id?: string | null; email?: string | null } | null | undefined,
): ProjectCapabilities {
  if (!teamMembers?.length || !user) return EMPTY_PROJECT_CAPABILITIES;
  const userId = (user.id ?? '').trim();
  const userEmail = (user.email ?? '').trim().toLowerCase();
  const match = teamMembers.find((m) => {
    const memberId = (m.id ?? m.user_id ?? '').trim();
    if (userId && memberId === userId) return true;
    const memberEmail = (m.email ?? '').trim().toLowerCase();
    return Boolean(userEmail) && memberEmail === userEmail;
  });
  if (!match) return EMPTY_PROJECT_CAPABILITIES;
  if (isOwnerRoleName(match.role)) return match.capabilities ?? FULL_PROJECT_CAPABILITIES;
  return match.capabilities ?? EMPTY_PROJECT_CAPABILITIES;
}

// ── useProjectRoles: fetch once per session, cached in-module ────────────

interface ProjectRolesCache {
  promise: Promise<ProjectRoleOption[]> | null;
  data: ProjectRoleOption[] | null;
  error: Error | null;
}

const projectRolesCache: ProjectRolesCache = { promise: null, data: null, error: null };

export interface UseProjectRolesResult {
  roles: ProjectRoleOption[];
  loading: boolean;
  error: Error | null;
  /**
   * Roles the actor may assign to others. AC2/AC3: Owner is never assignable
   * via the team-members UI; ownership transfer is a separate explicit action.
   */
  assignableRoles: ProjectRoleOption[];
}

/**
 * Fetch project-scope roles once per session, whitelist to the canonical
 * Owner/Editor/Member, sort, and fall back to placeholder entries (empty
 * `role_id`) so the dropdown still renders 3 options when backend is empty.
 */
export function useProjectRoles(): UseProjectRolesResult {
  const fetchRoles = useGetProjectRoles();
  const [rawRoles, setRawRoles] = useState<ProjectRoleOption[]>(
    projectRolesCache.data ?? [],
  );
  const [loading, setLoading] = useState<boolean>(projectRolesCache.data === null);
  const [error, setError] = useState<Error | null>(projectRolesCache.error);

  useEffect(() => {
    if (projectRolesCache.data !== null) return;

    let cancelled = false;
    const inflight =
      projectRolesCache.promise ??
      (projectRolesCache.promise = fetchRoles().then(
        (rows) => {
          projectRolesCache.data = rows;
          projectRolesCache.error = null;
          projectRolesCache.promise = null;
          return rows;
        },
        (err: unknown) => {
          projectRolesCache.error = err instanceof Error ? err : new Error(String(err));
          projectRolesCache.promise = null;
          throw projectRolesCache.error;
        },
      ));

    setLoading(true);
    inflight
      .then((rows) => {
        if (cancelled) return;
        setRawRoles(rows);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err : new Error(String(err)));
        setRawRoles([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [fetchRoles]);

  const roles = useMemo<ProjectRoleOption[]>(
    () => normalizeProjectRoles(rawRoles),
    [rawRoles],
  );

  const assignableRoles = useMemo(
    () => roles.filter((r) => r.role_name !== PROJECT_ROLE_NAMES.OWNER),
    [roles],
  );

  return { roles, loading, error, assignableRoles };
}

/**
 * Apply the same canonical-name normalization used by `useProjectRoles` so
 * callers that fetch roles ad-hoc (e.g. inside save handlers) see Editor /
 * Member entries with their real `role_id` even when the API responds with
 * short labels like "Editor" / "Viewer".
 */
function normalizeProjectRoles(rawRoles: readonly ProjectRoleOption[]): ProjectRoleOption[] {
  const byName = new Map<string, ProjectRoleOption>();
  for (const role of rawRoles) {
    const canonicalRoleName = toCanonicalProjectRoleName(role.role_name);
    if (!canonicalRoleName) continue;
    if (!byName.has(canonicalRoleName)) {
      byName.set(canonicalRoleName, { ...role, role_name: canonicalRoleName });
    }
  }
  return PROJECT_ROLE_FALLBACK.map(
    (fallback) => byName.get(fallback.role_name) ?? fallback,
  ).sort(
    (a, b) =>
      (PROJECT_ROLE_DISPLAY_ORDER[a.role_name] ?? 99) -
      (PROJECT_ROLE_DISPLAY_ORDER[b.role_name] ?? 99),
  );
}

/**
 * Returns an async resolver that guarantees a real `role_id` for Owner /
 * Editor / Member at call time. Uses the in-module cache when available and
 * otherwise awaits a fresh fetch — required because save handlers may run
 * before the `useProjectRoles` effect has populated the cache, in which case
 * `findProjectRoleId` would otherwise return `undefined` for non-Owner rows
 * and the backend rejects the team_members payload.
 */
export function useResolveProjectRoleId(): (
  roleName: string | undefined | null,
) => Promise<string | undefined> {
  const fetchRoles = useGetProjectRoles();

  return useCallback(
    async (roleName: string | undefined | null): Promise<string | undefined> => {
      if (!roleName) return undefined;

      if (projectRolesCache.data === null) {
        try {
          const inflight =
            projectRolesCache.promise ??
            (projectRolesCache.promise = fetchRoles().then(
              (rows) => {
                projectRolesCache.data = rows;
                projectRolesCache.error = null;
                projectRolesCache.promise = null;
                return rows;
              },
              (err: unknown) => {
                projectRolesCache.error = err instanceof Error ? err : new Error(String(err));
                projectRolesCache.promise = null;
                throw projectRolesCache.error;
              },
            ));
          await inflight;
        } catch {
          // Fall through to attempt resolution against whatever is cached.
        }
      }

      const cached = projectRolesCache.data ?? [];
      return findProjectRoleId(normalizeProjectRoles(cached), roleName);
    },
    [fetchRoles],
  );
}
