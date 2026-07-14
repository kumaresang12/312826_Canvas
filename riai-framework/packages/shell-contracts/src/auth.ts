/**
 * Auth contracts — implemented by @riai/canvas-shell, consumed by plugins via useAuth().
 *
 * Key rule: in the RIAI BFF model the browser NEVER holds downstream tokens.
 * The BFF injects Authorization server-side from the cookie session.
 * Plugins call relative URLs — the cookie travels automatically.
 * getToken() returns null in production (BffCookieAdapter).
 */

export interface AuthAdapter {
  initialize(): Promise<void>;
  isLoggedIn(): Promise<boolean>;
  logout(): Promise<void>;
  /**
   * Returns a token only in local dev (OfflineDevelopmentAdapter).
   * Returns null in production — BFF handles token injection server-side.
   */
  getToken(): Promise<string | null>;
  refreshToken?(): Promise<string | null>;
  // TODO(auth-sync-token): Consumers like @riai/ump-web build API modules that
  // inject Bearer tokens synchronously (authHeaders() inline in fetch calls).
  // The async getToken() works fine since all API calls are already async, but
  // there is no canonical pattern documented for non-React modules to access the
  // token. Consider: (a) a getCachedToken(): string | null on the adapter for the
  // in-memory cached value, or (b) a module-level token store that the shell
  // populates after initialize() so consumers can import it synchronously.
  // See: 312826_ump/web/src/_shell-stubs/pkce.ts (getStoredToken) and
  //      312826_ump/web/src/api/ump-api.ts (authHeaders).
}

export interface AuthUser {
  email: string;
  name?: string;
  /** Keycloak groups — used for route gating via requiredGroups */
  groups: string[];
  /** Stable user id (Keycloak `sub`), when available */
  id?: string;
  /**
   * Keycloak realm/client roles. Reconciles the RIAI `roles` model with the
   * `groups` model: adapters should still populate `groups` for route gating
   * even if the BFF only returns roles (map roles → groups).
   */
  roles?: string[];
  /** Tenant id, when the BFF provides one (used for tenant theming) */
  tenant?: string;
}

export interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  /** 'loading' until the adapter has initialised; 'loaded' thereafter */
  state: 'loading' | 'loaded';
  logout: () => Promise<void>;
  /**
   * Redirect to SSO login (production BFF flow). Optional because not every
   * adapter needs it (the offline dev adapter auto-authenticates).
   */
  login?: (returnTo?: string) => void;
}
