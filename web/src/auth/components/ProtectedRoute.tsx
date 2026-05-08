import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';

import Loader from '../../components/Loader';
import { ROUTE_PATHS } from '../../router/routes';
import { STORAGE_KEYS } from '../authUtils';
import { useAuth } from '../hooks/useAuth';
import { redirectToSsoLogin } from '../services/BffAuthAPI';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredRoles?: string[];
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, requiredRoles }) => {
  const { status, user } = useAuth();
  const location = useLocation();

  React.useEffect(() => {
    const isLogoutInProgress = sessionStorage.getItem(STORAGE_KEYS.LOGOUT_IN_PROGRESS) === '1';
    if (isLogoutInProgress) {
      return;
    }

    if (status === 'authenticated') {
      return;
    }
    if (status === 'loading' || status === 'error') {
      return;
    }

    const returnTo = `${location.pathname}${location.search}${location.hash}`;
    localStorage.setItem(STORAGE_KEYS.AUTH_REDIRECT, returnTo);
    redirectToSsoLogin(returnTo || ROUTE_PATHS.HOME);
  }, [status, location.pathname, location.search, location.hash]);

  if (status === 'loading') {
    return <Loader text="Loading..." />;
  }
  if (status === 'error') {
    return <Navigate to={ROUTE_PATHS.UNAUTHORIZED} replace />;
  }
  if (status !== 'authenticated') {
    return <Loader text="Redirecting to SSO..." />;
  }

  if (!user?.roles?.length) {
    return <Navigate to={ROUTE_PATHS.UNAUTHORIZED} replace />;
  }

  // Check role-based access
  if (requiredRoles && requiredRoles.length > 0) {
    const hasRequiredRole = requiredRoles.some((role) => user?.roles?.includes(role));

    if (!hasRequiredRole) {
      return (
        <div className="flex min-h-screen items-center justify-center">
          <div className="rounded-lg bg-bg-canvas p-8 shadow-lg">
            <h2 className="mb-4 text-xl font-semibold text-red-600">Access Denied</h2>
            <p className="text-gray-700">You don't have permission to access this page.</p>
          </div>
        </div>
      );
    }
  }

  return <>{children}</>;
};
