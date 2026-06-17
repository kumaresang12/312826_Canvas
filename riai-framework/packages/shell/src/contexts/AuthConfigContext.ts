import { createContext } from 'react';
import type { AuthUser } from '@riai/canvas-contracts';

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
   * landing can return the user there after login. When `autoLogin` is `false` and
   * `loginPath` is unset, it defaults to `'/'` and the shell mounts a built-in landing
   * page there automatically.
   */
  loginPath?: string;
  /**
   * Where to redirect an authenticated user AFTER they log in via the built-in (or
   * canvas) landing page when there is no `?returnTo=` param in the URL (i.e. the user
   * arrived at the landing directly, not via a guarded-route redirect).
   *
   * Defaults to the first non-root plugin route registered at start-up. Set this
   * explicitly when you want to send the user to a specific page after every login.
   * Example: `{ autoLogin: false, successPath: '/dashboard' }`.
   */
  successPath?: string;
  /**
   * Called once per session immediately after the adapter resolves a successful
   * authentication (any adapter). Use this for product-specific post-auth work such as
   * syncing the user record to a backend store. Runs fire-and-forget; errors are the
   * caller's responsibility.
   */
  onAuthenticated?: (user: AuthUser) => void;
}

export const DEFAULT_AUTH_CONFIG: AuthConfig = { autoLogin: true };

export const AuthConfigContext = createContext<AuthConfig>(DEFAULT_AUTH_CONFIG);
