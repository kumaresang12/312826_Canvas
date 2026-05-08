import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { keycloakConfig } from '../config/keycloak.config';
import { ROUTE_PATHS } from '../../router/routes';
import { getRouteUrl } from '../../utils/assets';
import { clearTokens, decodeToken, isUserAuthenticated, setTokens, STORAGE_KEYS } from '../authUtils';
import { exchangeCodeForTokens } from '../services/KeycloakAPI';
import { clearPKCEParams, retrievePKCEParams, validateState } from '../utils/pkce';

export const AuthCallback: React.FC = () => {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const isProcessingRef = useRef(false);

  useEffect(() => {
    handleCallback();
  }, []);

  const handleCallback = async () => {
    // Early return if user has valid authentication
    // This handles: back button after login, manual navigation to /callback while logged in
    if (isUserAuthenticated()) {
      const currentUser = decodeToken({
        accessToken: localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN) || '',
        refreshToken: localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN) || '',
        idToken: localStorage.getItem(STORAGE_KEYS.ID_TOKEN) || '',
        expiresIn: 0,
      });

      if (!currentUser) {
        // If tokens cannot be decoded, treat the session as invalid rather than unauthorized.
        clearTokens();
        clearPKCEParams();
        window.location.replace(getRouteUrl(ROUTE_PATHS.LOGIN));
        return;
      }

      // Allow any authenticated user through — KC roles may not be assigned yet.
      // Role-specific page access is still enforced by ProtectedRoute when requiredRoles is set.
      const hasAppAccess = true; // !!currentUser.resource_access?.[keycloakConfig.clientId]?.roles?.length;

      // Clear any stale PKCE params before redirecting
      clearPKCEParams();

      window.location.replace(getRouteUrl(hasAppAccess ? ROUTE_PATHS.HOME : ROUTE_PATHS.UNAUTHORIZED));
      return;
    }

    // Prevent double execution (React StrictMode causes double render in dev)
    if (isProcessingRef.current) {
      console.info(
        "[AuthCallback] Already processing, skipping duplicate call",
      );
      return;
    }

    isProcessingRef.current = true;
    console.info("[AuthCallback] Starting callback handling...");

    try {
      // Parse URL parameters
      const params = new URLSearchParams(window.location.search);
      const code = params.get("code");
      const state = params.get("state");
      const errorParam = params.get("error");
      const errorDescription = params.get("error_description");

      console.info("[AuthCallback] URL params:", {
        hasCode: !!code,
        hasState: !!state,
        error: errorParam,
        error_description: errorDescription,
      });

      // Check for error from Keycloak (e.g. invalid redirect_uri, access_denied)
      if (errorParam) {
        const msg = errorDescription
          ? `${errorParam}: ${errorDescription}`
          : errorParam;
        throw new Error(msg);
      }

      // Validate required parameters
      if (!code || !state) {
        throw new Error("Missing authorization code or state");
      }

      // Check if PKCE is enabled
      const usePKCE = import.meta.env.VITE_USE_PKCE !== "false";
      let codeVerifier: string | undefined;

      if (usePKCE) {
        // Retrieve stored PKCE parameters first (before validation to preserve state)
        const pkceParams = retrievePKCEParams();
        if (!pkceParams) {
          throw new Error("PKCE parameters not found in session");
        }
        console.info("[AuthCallback] PKCE parameters retrieved:", {
          hasVerifier: !!pkceParams.codeVerifier,
          storedState: pkceParams.state,
          receivedState: state,
        });

        // Validate state (CSRF protection)
        const isValidState = validateState(state);
        console.info("[AuthCallback] State validation result:", isValidState);

        if (!isValidState) {
          throw new Error("Invalid state parameter - possible CSRF attack");
        }
        console.info("[AuthCallback] State validated successfully");

        codeVerifier = pkceParams.codeVerifier;
      } else {
        console.info("[AuthCallback] PKCE disabled - skipping PKCE validation");
        // Note: In non-PKCE mode, you may want to add alternative state validation
        // For now, we'll still validate state if it exists in sessionStorage
        const isValidState = validateState(state);
        if (!isValidState) {
          console.warn(
            "[AuthCallback] State validation failed, but continuing without PKCE",
          );
        }
      }

      // Exchange code for tokens
      console.info("[AuthCallback] Exchanging code for tokens...");
      const tokenResponse = await exchangeCodeForTokens(code, codeVerifier);
      console.info("[AuthCallback] Token exchange successful");

      // Store tokens
      setTokens({
        accessToken: tokenResponse.access_token,
        refreshToken: tokenResponse.refresh_token,
        idToken: tokenResponse.id_token,
        expiresIn: tokenResponse.expires_in,
      });
      console.info("[AuthCallback] Tokens stored successfully");

      const claims = decodeToken({
        accessToken: tokenResponse.access_token,
        refreshToken: tokenResponse.refresh_token,
        idToken: tokenResponse.id_token,
        expiresIn: tokenResponse.expires_in,
      });
      // Allow any authenticated user through — KC roles may not be assigned yet.
      // Role-specific page access is still enforced by ProtectedRoute when requiredRoles is set.
      const hasAppAccess = !!claims; // was: !!claims?.resource_access?.[keycloakConfig.clientId]?.roles?.length

      // Clear PKCE params
      clearPKCEParams();

      // Get redirect path (default to home if not set or was /login)
      const savedPath = localStorage.getItem(STORAGE_KEYS.AUTH_REDIRECT);
      const redirectPath = hasAppAccess && savedPath && savedPath !== ROUTE_PATHS.LOGIN
        ? savedPath
        : hasAppAccess
          ? ROUTE_PATHS.HOME
          : ROUTE_PATHS.UNAUTHORIZED;
      localStorage.removeItem(STORAGE_KEYS.AUTH_REDIRECT);

      if (!hasAppAccess) {
        clearTokens();
      }

      console.info('[AuthCallback] Redirecting to:', redirectPath);

      // User creation is handled in AuthProvider when auth state becomes authenticated.

      // Force a page reload to ensure AuthProvider re-initializes with new tokens
      window.location.replace(getRouteUrl(redirectPath));
    } catch (error) {
      console.error("[AuthCallback] Error:", error);
      const errorMessage =
        error instanceof Error ? error.message : "Authentication failed";
      setError(errorMessage);
      isProcessingRef.current = false;

      // Clear any partial state
      clearPKCEParams();

      // Redirect to login after showing error
      setTimeout(() => {
        navigate(ROUTE_PATHS.LOGIN, { replace: true });
      }, 3000);
    }
  };

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-gray-50">
      {error ? (
        <div className="text-center">
          <div className="mb-4 inline-block rounded-full bg-red-100 p-3">
            <svg
              className="svg-icon text-red-600"
              width={20}
              height={20}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </div>
          <h2 className="mb-2 text-xl font-semibold text-gray-900">
            Authentication Failed
          </h2>
          <p className="mb-4 text-gray-600">{error}</p>
          <p className="text-sm text-gray-500">Redirecting to login page...</p>
        </div>
      ) : (
        <div className="text-center">
          <div className="mb-4 inline-block animate-spin rounded-full border-4 border-gray-200 border-t-blue-600 h-10 w-10" />
          <p className="text-gray-600 text-sm">Completing sign-in…</p>
        </div>
      )}
    </div>
  );
};
