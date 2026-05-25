/**
 * Minimal JSON-Patch reducer for the AG-UI brief stream.
 *
 * Extracted out of `useBriefStream.ts` so it is independently testable
 * (the hook module transitively loads Keycloak config, which trips the
 * Vitest environment unless we keep the reducer pure).
 *
 * Scope: the subset of RFC 6902 (`replace` / `add` / `remove`) actually
 * emitted by the UMP API today. UMP emits only depth-1 and depth-2
 * paths (e.g. `/audienceOptions`, `/sectionStatus/audience`). Anything
 * deeper is rejected loudly — see `MAX_PATCH_DEPTH` below.
 */

// JSON-Patch ops we accept from the server. UMP emits only `replace`
// today (per agui/router.py STATE_DELTA emitter), but `add` / `remove`
// are cheap insurance.
export type JsonPatchOp =
  | { op: 'replace'; path: string; value: unknown }
  | { op: 'add'; path: string; value: unknown }
  | { op: 'remove'; path: string };

/**
 * Maximum JSON-Patch path depth supported by this reducer.
 *
 * UMP API today emits only depth-2 paths (`/sectionStatus/audience`,
 * `/audienceOptions`). The handler walks `parts.length - 1` levels and
 * creates `{}` placeholders for any missing intermediate node, which is
 * fine for depth ≤ 2 but would silently create `{ status: {} }` instead
 * of setting `.status` if a depth-3 path like `/sectionStatus/audience/status`
 * ever arrived. Asserting here surfaces the regression at the seam rather
 * than after Canvas state has been corrupted. If/when UMP emits deeper
 * paths, swap this reducer for `fast-json-patch` (already a transitive
 * dep of `@ag-ui/client`) and drop the limit. (Sergio review on PR #486.)
 */
export const MAX_PATCH_DEPTH = 2;

/** Apply a minimal JSON-Patch (replace/add/remove) on a cloned object. */
export function applyPatchOps<T extends Record<string, unknown>>(
  target: T,
  ops: JsonPatchOp[],
): T {
  const out = (typeof structuredClone === 'function'
    ? structuredClone(target)
    : JSON.parse(JSON.stringify(target))) as Record<string, unknown>;
  for (const op of ops) {
    const parts = (op.path || '').split('/').filter(Boolean);
    if (parts.length === 0) continue;
    if (parts.length > MAX_PATCH_DEPTH) {
      // Loud signal — surfaces the contract regression at the seam.
      // Drop the op rather than silently corrupting nested state.
      // eslint-disable-next-line no-console
      console.error(
        `[applyPatchOps] received path depth ${parts.length} (max ${MAX_PATCH_DEPTH}). ` +
          `Path: ${op.path}. Op dropped — upgrade to fast-json-patch before emitting deeper paths.`,
      );
      continue;
    }
    let parent: Record<string, unknown> = out;
    for (let i = 0; i < parts.length - 1; i++) {
      const key = parts[i];
      if (typeof parent[key] !== 'object' || parent[key] === null) parent[key] = {};
      parent = parent[key] as Record<string, unknown>;
    }
    const leaf = parts[parts.length - 1];
    if (op.op === 'remove') {
      delete parent[leaf];
    } else {
      parent[leaf] = op.value;
    }
  }
  return out as T;
}
