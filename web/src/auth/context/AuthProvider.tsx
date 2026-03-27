import React, { createContext, useCallback, useEffect, useState } from 'react';

import { ROUTE_PATHS } from '../../router/routes';
import {
  clearTokens,
  decodeToken,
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

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [authState, setAuthState] = useState<AuthState>({
    status: 'loading',
    user: null,
    error: null,
  });

  // Task executed after a user is confirmed authenticated.
  // Fire-and-forget: POST to /user endpoint to create user in DB.
  // Does not block page load.
  const runPostAuthTask = useCallback((user: User) => {
    console.info('[Auth] runPostAuthTask: user authenticated', user);

    // Fire-and-forget async IIFE - does not await in main flow
    (async () => {
      try {
        const accessToken = getAccessToken();
        if (!accessToken) {
          console.warn('[Auth] No access token available for user creation');
          return;
        }

        const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || '';
        const response = await fetch(`${apiBaseUrl}/v1/user`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        });

        if (!response.ok) {
          console.error(
            '[Auth] User creation request failed:',
            response.status,
            response.statusText
          );
          return;
        }

        console.info('[Auth] User created in DB successfully');
      } catch (error) {
        console.error('[Auth] User creation error:', error);
      }
    })();
  }, []);

  /**
   * Initialize auth on app load
   * - ONLY restores existing valid session
   * - DOES NOT refresh tokens
   */
  useEffect(() => {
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
        roles: userData.realm_access?.roles || [],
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
        roles: claims.realm_access?.roles || [],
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
