import type { AuthAdapter, AuthUser } from '@riai/canvas-contracts';

// Allow consumers to configure the offline dev user via env vars without
// modifying the framework. Useful when guest routes declare requiredGroups
// that the generic dev user doesn't hold (e.g. product-specific Keycloak groups).
//
//   VITE_CANVAS_OFFLINE_GROUPS=riai-developers,my-product-group
//   VITE_CANVAS_OFFLINE_EMAIL=custom@dev.local
//   VITE_CANVAS_OFFLINE_NAME=Custom Dev
function buildDevUser(): AuthUser {
  const groupsEnv = import.meta.env.VITE_CANVAS_OFFLINE_GROUPS as string | undefined;
  const groups = groupsEnv
    ? groupsEnv.split(',').map((g: string) => g.trim()).filter(Boolean)
    : ['riai-developers'];
  return {
    email: (import.meta.env.VITE_CANVAS_OFFLINE_EMAIL as string | undefined) ?? 'dev@riai.local',
    name: (import.meta.env.VITE_CANVAS_OFFLINE_NAME as string | undefined) ?? 'Dev User',
    groups,
  };
}

const DEV_USER: AuthUser = buildDevUser();

/**
 * Local development adapter — no BFF, no Keycloak needed.
 *
 * Immediately authenticates with a stub dev user so you can run the shell
 * and test plugins without a backend. Activated when VITE_CANVAS_AUTH is
 * not set or set to 'offline', or when import.meta.env.DEV is true.
 */
export class OfflineDevelopmentAdapter implements AuthAdapter {
  private _isAuthenticated = false;

  async initialize(): Promise<void> {
    this._isAuthenticated = true;
    console.info(
      '[OfflineDevelopmentAdapter] Dev mode active — authenticated as',
      DEV_USER.email,
    );
  }

  async isLoggedIn(): Promise<boolean> {
    return this._isAuthenticated;
  }

  async logout(): Promise<void> {
    this._isAuthenticated = false;
    console.info('[OfflineDevelopmentAdapter] Logged out');
  }

  /** Returns a stub token — only used if a plugin explicitly requests it in dev */
  async getToken(): Promise<string> {
    return 'offline-dev-token';
  }

  getUser(): AuthUser {
    return DEV_USER;
  }
}
