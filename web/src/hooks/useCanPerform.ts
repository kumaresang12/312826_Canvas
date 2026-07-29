/**
 * `useCanPerform` — RBAC permission check hook.
 *
 * Returns `true` when the current user's CP workspace scopes include the
 * requested action, `false` otherwise.
 *
 * While the my-access response is still loading, the hook returns `false`
 * so that restricted buttons are hidden by default until permissions are
 * confirmed (fail-closed).  Pass `defaultWhenLoading = true` to opt into
 * a fail-open behaviour for non-sensitive affordances if needed.
 *
 * Usage:
 * ```tsx
 * const canCreate = useCanPerform(PROJECT_ACTIONS.CREATE);
 * {canCreate && <button onClick={handleCreate}>Create Project</button>}
 * ```
 *
 * Multi-action check:
 * ```tsx
 * const canEdit = useCanPerform([PROJECT_ACTIONS.METADATA_EDIT, PROJECT_ACTIONS.MEMBER_MANAGE]);
 * ```
 */

import { useRbacStore } from '../stores/rbacStore';

/**
 * Check whether the current user is allowed to perform `action`.
 *
 * @param action  A single action string or an array of action strings.
 *                When an array is supplied, returns `true` if the user has
 *                ALL of the requested actions.
 * @param defaultWhenLoading  Value returned while the my-access fetch is
 *                            still in-flight.  Defaults to `false` (fail-closed).
 */
export function useCanPerform(
  action: string | string[],
  defaultWhenLoading = false,
): boolean {
  const constructScopes = useRbacStore((s) => s.constructScopes);
  const isLoading = useRbacStore((s) => s.isLoading);
  const hasLoaded = useRbacStore((s) => s.hasLoaded);

  if (isLoading || !hasLoaded) {
    return defaultWhenLoading;
  }

  const actions = Array.isArray(action) ? action : [action];
  return actions.every((a) => constructScopes.includes(a));
}
