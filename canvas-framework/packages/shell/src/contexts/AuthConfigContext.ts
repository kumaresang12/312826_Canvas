import { createContext } from 'react';

/**
 * Host-app auth behaviour, set once on `CanvasProvider` via the `auth` prop and read by
 * both the AuthProvider (whether to bounce to SSO) and the RouteGuard (how to treat an
 * unauthenticated user hitting a route). Keeping it in one context means the auth gate
 * is coherent — there's no lone flag that half the system ignores.
 */
export interface AuthConfig {
  /**
   * `true` (default): unauthenticated users are bounced straight to SSO login (the
   * production gate). `false`: resolve as unauthenticated and let the app render its own
   * login landing (public routes render; guarded routes go to `loginPath`).
   */
  autoLogin: boolean;
  /**
   * Where to send an unauthenticated user who hits a *guarded* route (a route with
   * `requiredGroups`) when `autoLogin` is `false` — i.e. the app's login landing route,
   * e.g. `'/'`. The attempted location is preserved as a `?returnTo=` query so the
   * landing can return the user there after login. When unset, guarded routes render
   * nothing for unauthenticated users.
   */
  loginPath?: string;
}

export const DEFAULT_AUTH_CONFIG: AuthConfig = { autoLogin: true };

export const AuthConfigContext = createContext<AuthConfig>(DEFAULT_AUTH_CONFIG);
