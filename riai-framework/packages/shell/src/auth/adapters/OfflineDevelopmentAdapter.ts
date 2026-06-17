import type { AuthAdapter, AuthUser } from '@riai/canvas-contracts';

const DEV_USER: AuthUser = {
  email: 'dev@riai.local',
  name: 'Dev User',
  groups: ['riai-developers'],
};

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
