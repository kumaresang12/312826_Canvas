import React, { useEffect } from 'react';

import { getConfig } from '../../config/runtime';
import AuthSkeletonScreen from './AuthSkeletonScreen';
import { ROUTE_PATHS } from '../../router/routes';
import { getRouteUrl } from '../../utils/assets';

const AUTH_CALLBACK_RELAY_KEY = 'auth_callback_last_relay_query';

export const AuthCallback: React.FC = () => {
  useEffect(() => {
    const query = window.location.search;
    if (query.includes('code=') || query.includes('error=')) {
      const apiBaseUrl = getConfig('VITE_API_BASE_URL');
      if (apiBaseUrl) {
        const lastRelayedQuery = sessionStorage.getItem(AUTH_CALLBACK_RELAY_KEY);
        if (lastRelayedQuery === query) {
          // React StrictMode can invoke effects twice in development; avoid
          // relaying the same authorization code twice.
          return;
        }
        sessionStorage.setItem(AUTH_CALLBACK_RELAY_KEY, query);

        // If Keycloak redirects to frontend /auth/callback, relay to backend so
        // server-side code exchange can create the HttpOnly session cookie.
        window.location.replace(`${apiBaseUrl}/auth/callback${query}`);
        return;
      }
    }

    sessionStorage.removeItem(AUTH_CALLBACK_RELAY_KEY);

    const fallbackRoute = window.location.search ? ROUTE_PATHS.LOGIN : ROUTE_PATHS.HOME;
    window.location.replace(getRouteUrl(fallbackRoute));
  }, []);

  return (
    <AuthSkeletonScreen />
  );
};
