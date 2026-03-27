import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { ROUTE_PATHS } from '../../router/routes';
import { getRouteUrl } from '../../utils/assets';
import { getAccessToken, isUserAuthenticated, setTokens, STORAGE_KEYS } from '../authUtils';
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
      // Clear any stale PKCE params before redirecting
      clearPKCEParams();
      window.location.replace(getRouteUrl(ROUTE_PATHS.HOME));
      return;
    }

    // Prevent double execution (React StrictMode causes double render in dev)
    if (isProcessingRef.current) {
      console.info('[AuthCallback] Already processing, skipping duplicate call');
      return;
    }

    isProcessingRef.current = true;
    console.info('[AuthCallback] Starting callback handling...');

    try {
      // Parse URL parameters
      const params = new URLSearchParams(window.location.search);
      const code = params.get('code');
      const state = params.get('state');
      const errorParam = params.get('error');
      const errorDescription = params.get('error_description');

      console.info('[AuthCallback] URL params:', {
        hasCode: !!code,
        hasState: !!state,
        error: errorParam,
        error_description: errorDescription,
      });

      // Check for error from Keycloak (e.g. invalid redirect_uri, access_denied)
      if (errorParam) {
        const msg = errorDescription ? `${errorParam}: ${errorDescription}` : errorParam;
        throw new Error(msg);
      }

      // Validate required parameters
      if (!code || !state) {
        throw new Error('Missing authorization code or state');
      }

      // Check if PKCE is enabled
      const usePKCE = import.meta.env.VITE_USE_PKCE !== 'false';
      let codeVerifier: string | undefined;

      if (usePKCE) {
        // Retrieve stored PKCE parameters first (before validation to preserve state)
        const pkceParams = retrievePKCEParams();
        if (!pkceParams) {
          throw new Error('PKCE parameters not found in session');
        }
        console.info('[AuthCallback] PKCE parameters retrieved:', {
          hasVerifier: !!pkceParams.codeVerifier,
          storedState: pkceParams.state,
          receivedState: state,
        });

        // Validate state (CSRF protection)
        const isValidState = validateState(state);
        console.info('[AuthCallback] State validation result:', isValidState);

        if (!isValidState) {
          throw new Error('Invalid state parameter - possible CSRF attack');
        }
        console.info('[AuthCallback] State validated successfully');

        codeVerifier = pkceParams.codeVerifier;
      } else {
        console.info('[AuthCallback] PKCE disabled - skipping PKCE validation');
        // Note: In non-PKCE mode, you may want to add alternative state validation
        // For now, we'll still validate state if it exists in sessionStorage
        const isValidState = validateState(state);
        if (!isValidState) {
          console.warn('[AuthCallback] State validation failed, but continuing without PKCE');
        }
      }

      // Exchange code for tokens
      console.info('[AuthCallback] Exchanging code for tokens...');
      const tokenResponse = await exchangeCodeForTokens(code, codeVerifier);
      console.info('[AuthCallback] Token exchange successful');

      // Store tokens
      setTokens({
        accessToken: tokenResponse.access_token,
        refreshToken: tokenResponse.refresh_token,
        idToken: tokenResponse.id_token,
        expiresIn: tokenResponse.expires_in,
      });
      console.info('[AuthCallback] Tokens stored successfully');

      // Clear PKCE params
      clearPKCEParams();

      // Fire-and-forget: POST to /user endpoint to create user in DB
      // This only runs once after SSO completes (not on page refresh or token refresh)
      (async () => {
        try {
          const accessToken = getAccessToken();
          if (!accessToken) {
            console.warn('[AuthCallback] No access token available for user creation');
            return;
          }

          const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || '';
          const response = await fetch(`${apiBaseUrl}/v1/users`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
          });

          if (!response.ok) {
            console.error(
              '[AuthCallback] User creation request failed:',
              response.status,
              response.statusText
            );
            return;
          }

          console.info('[AuthCallback] User created in DB successfully');
        } catch (error) {
          console.error('[AuthCallback] User creation error:', error);
        }
      })();

      // Get redirect path (default to home if not set or was /login)
      const savedPath = localStorage.getItem(STORAGE_KEYS.AUTH_REDIRECT);
      const redirectPath =
        savedPath && savedPath !== ROUTE_PATHS.LOGIN ? savedPath : ROUTE_PATHS.HOME;
      localStorage.removeItem(STORAGE_KEYS.AUTH_REDIRECT);

      console.info('[AuthCallback] Redirecting to:', redirectPath);

      // Force a page reload to ensure AuthProvider re-initializes with new tokens
      window.location.replace(getRouteUrl(redirectPath));
    } catch (error) {
      console.error('[AuthCallback] Error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Authentication failed';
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
      {error && (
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
          <h2 className="mb-2 text-xl font-semibold text-gray-900">Authentication Failed</h2>
          <p className="mb-4 text-gray-600">{error}</p>
          <p className="text-sm text-gray-500">Redirecting to login page...</p>
        </div>
      )}
    </div>
  );
};
