/**
 * UMP re-authentication state bridge (RIAI-5824).
 *
 * The BFF re-auth flow is a *full-page* SSO round-trip: the browser navigates
 * to Keycloak and back, so any React in-memory state is lost. Route-level
 * `return_to` (handled by BffAuthAPI) restores *where* the user was; this
 * module restores *what they were doing* by snapshotting volatile,
 * not-yet-persisted authoring state to sessionStorage immediately before the
 * redirect and rehydrating it when the user lands back on the same route.
 *
 * Scope: UMP only. The auth layer (BffAuthAPI) stays generic and knows nothing
 * about briefs — UMP code calls {@link beginUmpReauth} so the capture happens
 * in the UMP layer where the state lives.
 *
 * Storage: sessionStorage (per-tab, cleared on tab close) keyed
 * `ump:reauth:<key>`. Callers own the key (e.g. `brief-edit:<briefId>`) and
 * must {@link popUmpReauthSnapshot} on rehydrate so a snapshot is consumed
 * exactly once.
 */
import { hasValidBffSession, triggerSsoReauth } from '../auth/services/BffAuthAPI';

const STORAGE_PREFIX = 'ump:reauth:';

type SnapshotProvider = () => Record<string, unknown>;

// Providers register the slice of in-memory state worth preserving. We keep a
// registry (rather than capturing at the call site) because the redirect is
// triggered deep inside the fetch layer, far from the component state.
const providers = new Map<string, SnapshotProvider>();

/**
 * Register a snapshot provider for `key`. Returns an unregister function
 * suitable for a React effect cleanup. Re-registering the same key replaces
 * the previous provider (last writer wins — matches a component re-mount).
 */
export function registerUmpReauthSnapshot(key: string, provider: SnapshotProvider): () => void {
  providers.set(key, provider);
  return () => {
    // Only delete if we still own the slot — guards against a stale cleanup
    // clobbering a provider registered by a newer mount with the same key.
    if (providers.get(key) === provider) {
      providers.delete(key);
    }
  };
}

/** Persist every registered provider's snapshot to sessionStorage. */
export function captureUmpReauthSnapshots(): void {
  for (const [key, provider] of providers) {
    try {
      const snapshot = provider();
      sessionStorage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(snapshot));
    } catch {
      // A single bad provider must not block the re-auth redirect.
    }
  }
}

/** Read and remove a previously captured snapshot. Returns null if absent. */
export function popUmpReauthSnapshot<T = Record<string, unknown>>(key: string): T | null {
  const storageKey = `${STORAGE_PREFIX}${key}`;
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (raw === null) return null;
    sessionStorage.removeItem(storageKey);
    return JSON.parse(raw) as T;
  } catch {
    sessionStorage.removeItem(storageKey);
    return null;
  }
}

/**
 * Snapshot UMP authoring state, then start the SSO re-auth round-trip.
 *
 * Single-flight via triggerSsoReauth's guard. Returns whether a redirect was
 * actually initiated (false if one was already pending).
 */
export function beginUmpReauth(returnTo?: string): boolean {
  captureUmpReauthSnapshots();
  return triggerSsoReauth(returnTo);
}

/**
 * Confirm a 401 is recoverable by re-login before redirecting.
 *
 * Used on stream/error paths where the response body's `session_required`
 * code isn't readable. Probes the BFF session: if there's genuinely no
 * session, capture + redirect; if the session is valid the 401 is a real
 * authz/config failure and we leave the caller to surface it (no redirect,
 * so no loop).
 */
export async function reauthIfSessionMissing(returnTo?: string): Promise<boolean> {
  const sessionAlive = await hasValidBffSession();
  if (sessionAlive) return false;
  return beginUmpReauth(returnTo);
}
