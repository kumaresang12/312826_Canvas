/**
 * Auth contracts — implemented by @riai/shell, consumed by plugins via useAuth().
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
}

export interface AuthUser {
  email: string;
  name?: string;
  /** Keycloak groups — used for route gating via requiredGroups */
  groups: string[];
}

export interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  /** 'loading' until the adapter has initialised; 'loaded' thereafter */
  state: 'loading' | 'loaded';
  logout: () => Promise<void>;
}
