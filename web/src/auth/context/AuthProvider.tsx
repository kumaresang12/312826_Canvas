import React, { createContext, useCallback, useEffect, useState } from 'react';

import { ROUTE_PATHS } from '../../router/routes';
import { getConfig } from '../../config/runtime';
import {
  clearTokens,
  decodeToken,
  getApplicationRoles,
  getApplicationGroups,
  getAccessToken,
  getIdToken,
  getRefreshToken,
  getStoredUserData,
  isTokenExpired,
  setTokens,
  STORAGE_KEYS,
} from '../authUtils';
import { keycloakConfig } from '../config/keycloak.config';
import { buildAuthorizationUrl, buildLogoutUrl, refreshAccessToken } from '../services/KeycloakAPI';
import type { AuthState, User } from '../types';
import {
  generateCodeChallenge,
  generateCodeVerifier,
  generateState,
  storePKCEParams,
} from '../utils/pkce';

export interface AuthContextValue extends AuthState {
  login: () => void;
  logout: () => void;
  refreshSession: () => Promise<void>;
  isAuthenticated: boolean;
  userInfo: User | null;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

interface AuthProviderProps {
  children: React.ReactNode;
}

// Dev bypass: set VITE_AUTH_BYPASS=true in .env.local to skip Keycloak (local testing only)
const DEV_AUTH_BYPASS =
  import.meta.env.DEV && import.meta.env.VITE_AUTH_BYPASS === 'true';

const DEV_USER = {
  id: 'dev-user',
  email: 'dev@local.test',
  name: 'Dev User',
  preferred_username: 'dev-user',
  roles: ['user', 'admin', 'briefing:create'],
  groups: ['312826-RIAI-ump-N-marketeer'],
};

// Inject a properly-formed fake JWT so jwtDecode() in authUtils doesn't throw
// "missing part #2". Canvas BFF calls will still fail with network errors
// (no VPN locally) but those are handled gracefully in BriefsPage/ProjectsContext.
if (DEV_AUTH_BYPASS) {
  const b64 = (obj: object) =>
    btoa(JSON.stringify(obj)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  const header = b64({ alg: 'HS256', typ: 'JWT' });
  const payload = b64({
    sub: 'dev-user',
    email: 'dev@local.test',
    name: 'Dev User',
    preferred_username: 'dev-user',
    realm_access: { roles: ['user', 'admin', 'briefing:create'] },
    resource_access: { 'ump-api': { roles: ['briefing:create'] } },
    // Keycloak group-membership mapper emits paths with a leading slash by default.
    // Match that shape so authUtils.getApplicationGroups strips it correctly.
    groups: ['/312826-RIAI-ump-N-marketeer'],
    exp: 9999999999,
  });
  const FAKE_DEV_TOKEN = `${header}.${payload}.ZmFrZXNpZ25hdHVyZQ`;
  localStorage.setItem('access_token', FAKE_DEV_TOKEN);
  localStorage.setItem('id_token', FAKE_DEV_TOKEN);
  localStorage.setItem('refresh_token', FAKE_DEV_TOKEN);
  localStorage.setItem('expires_at', String(Date.now() + 24 * 60 * 60 * 1000));
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [authState, setAuthState] = useState<AuthState>(
    DEV_AUTH_BYPASS
      ? { status: 'authenticated', user: DEV_USER, error: null }
      : { status: 'loading', user: null, error: null },
  );

  const hasRunPostAuthTaskRef = React.useRef(false);
  const hasAppRoles = !!authState.user?.roles?.length;

  const runPostAuthTask = useCallback(async () => {
    if (hasRunPostAuthTaskRef.current) return;

    const accessToken = getAccessToken();
    if (!accessToken) {
      console.warn('[Auth] No access token available for post-auth user creation');
      return;
    }

    const apiBaseUrl = getConfig('VITE_API_BASE_URL');
    try {
      const response = await fetch(`${apiBaseUrl}/v1/users`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });
      if (!response.ok) {
        console.error('[Auth] Post-auth user creation failed', response.status, response.statusText);
        return;
      }
      console.info('[Auth] User created in DB successfully');
      hasRunPostAuthTaskRef.current = true;
    } catch (error) {
      console.error('[Auth] Post-auth user creation error:', error);
    }
  }, []);

  useEffect(() => {
    if (authState.status === 'authenticated' && hasAppRoles) {
      void runPostAuthTask();
    }
  }, [authState.status, hasAppRoles, runPostAuthTask]);

  /**
   * Initialize auth on app load
   * - ONLY restores existing valid session
   * - DOES NOT refresh tokens
   */
  useEffect(() => {
    if (DEV_AUTH_BYPASS) return; // skip Keycloak init in dev bypass mode
    initializeAuth();
  }, []);

  const initializeAuth = () => {
    try {
      console.info('[Auth] Initializing (passive)...');

      // Check for all required tokens - all three tokens must be present
      const refreshToken = getRefreshToken();
      const accessToken = getAccessToken();
      const idToken = getIdToken();

      // No session at all - all tokens must be present
      if (!refreshToken || !accessToken || !idToken) {
        console.info('[Auth] Missing required tokens - all tokens must be present');
        clearTokens();
        setAuthState({
          status: 'unauthenticated',
          user: null,
          error: null,
        });
        return;
      }

      // Try to get user data from tokens
      const userData = getStoredUserData();

      // If we can't decode user data, session is invalid
      if (!userData) {
        console.info('[Auth] Cannot decode user data from tokens');
        clearTokens();
        setAuthState({
          status: 'unauthenticated',
          user: null,
          error: null,
        });
        return;
      }

      // Token expired → user must re-login
      if (isTokenExpired()) {
        console.info('[Auth] Token expired on load – no auto refresh');
        clearTokens();
        setAuthState({
          status: 'unauthenticated',
          user: null,
          error: null,
        });
        return;
      }

      // Restore user
      const user: User = {
        id: userData.sub,
        email: userData.email,
        name: userData.name,
        roles: getApplicationRoles(userData),
        groups: getApplicationGroups(userData),
      };

      setAuthState({
        status: 'authenticated',
        user,
        error: null,
      });
    } catch (error) {
      console.error('[Auth] Initialization failed:', error);
      clearTokens();
      setAuthState({
        status: 'unauthenticated',
        user: null,
        error: 'Session initialization failed',
      });
    }
  };

  /**
   * Explicit login
   */
  const login = useCallback(async () => {
    if (DEV_AUTH_BYPASS) return; // no-op in dev bypass mode
    try {
      const state = generateState();
      let codeChallenge: string | undefined;
      let codeVerifier: string | undefined;

      // Generate PKCE parameters only if PKCE is enabled
      const usePKCE = import.meta.env.VITE_USE_PKCE !== 'false';
      if (usePKCE) {
        codeVerifier = generateCodeVerifier();
        codeChallenge = await generateCodeChallenge(codeVerifier);
        storePKCEParams(codeVerifier, state);
      }

      const currentPath = window.location.pathname;
      if (currentPath !== ROUTE_PATHS.LOGIN) {
        localStorage.setItem(STORAGE_KEYS.AUTH_REDIRECT, currentPath);
      }

      // Pass identity provider from config to build authorization URL
      // This will add kc_idp_hint parameter to redirect directly to the identity provider
      const authUrl = buildAuthorizationUrl(
        state,
        codeChallenge,
        keycloakConfig.identityProvider
      );
      window.location.href = authUrl;
    } catch (error) {
      console.error('[Auth] Login failed:', error);
      setAuthState({
        status: 'error',
        user: null,
        error: 'Failed to initiate login',
      });
    }
  }, []);

  /**
   * Refresh session
   * - Called ONLY when session is active
   */
  const refreshSession = useCallback(async () => {
    try {
      const refreshToken = getRefreshToken();
      if (!refreshToken) throw new Error('No refresh token');

      const tokenResponse = await refreshAccessToken(refreshToken);

      const tokenData = {
        accessToken: tokenResponse.access_token,
        refreshToken: tokenResponse.refresh_token,
        idToken: tokenResponse.id_token,
        expiresIn: tokenResponse.expires_in,
      };

      setTokens(tokenData);

      const claims = decodeToken(tokenData);
      if (!claims) throw new Error('Invalid ID token');

      const user: User = {
        id: claims.sub,
        email: claims.email,
        name: claims.name,
        roles: getApplicationRoles(claims),
        groups: getApplicationGroups(claims),
      };

      setAuthState({
        status: 'authenticated',
        user,
        error: null,
      });
    } catch (error) {
      console.error('[Auth] Refresh failed:', error);
      clearTokens();
      setAuthState({
        status: 'unauthenticated',
        user: null,
        error: 'Session expired',
      });
    }
  }, []);

  /**
   * Logout
   */
  const logout = useCallback(() => {
    const idToken = getIdToken();

    console.info('[Auth] Logout initiated');
    console.info('[Auth] ID Token available:', idToken);

    const logoutUrl = buildLogoutUrl(idToken || undefined);
    console.info('[Auth] Logout URL:', logoutUrl);

    clearTokens();
    hasRunPostAuthTaskRef.current = false;

    setAuthState({
      status: 'unauthenticated',
      user: null,
      error: null,
    });

    window.location.href = logoutUrl;
  }, []);

  const isAuthenticated = authState.status === 'authenticated';

  return (
    <AuthContext.Provider
      value={{
        ...authState,
        login,
        logout,
        refreshSession,
        isAuthenticated,
        userInfo: authState.user,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
