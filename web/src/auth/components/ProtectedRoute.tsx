import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';

import Loader from '../../components/Loader';
import { ROUTE_PATHS } from '../../router/paths';
import { STORAGE_KEYS } from '../authUtils';
import { useAuth } from '../hooks/useAuth';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredRoles?: string[];
  /**
   * RIAI-4147 coarse-grained gate — user must be a member of at least one
   * of these Keycloak groups (e.g. `312826-RIAI-ump-N-marketeer`). When both
   * `requiredRoles` and `requiredGroups` are supplied, both must pass.
   * Fine-grained dynamic role mapping is a follow-up.
   */
  requiredGroups?: string[];
}

const AccessDenied: React.FC = () => (
  <div className="flex min-h-screen items-center justify-center">
    <div className="rounded-lg bg-bg-canvas p-8 shadow-lg">
      <h2 className="mb-4 text-xl font-semibold text-red-600">Access Denied</h2>
      <p className="text-gray-700">You don't have permission to access this page.</p>
    </div>
  </div>
);

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  requiredRoles,
  requiredGroups,
}) => {
  const { status, user } = useAuth();
  const location = useLocation();

  React.useEffect(() => {
    const isLogoutInProgress = sessionStorage.getItem(STORAGE_KEYS.LOGOUT_IN_PROGRESS) === '1';
    if (status === 'authenticated') {
      return;
    }
    if (status === 'loading' || status === 'error') {
      return;
    }

    const returnTo = `${location.pathname}${location.search}${location.hash}`;
    if (!isLogoutInProgress) {
      localStorage.setItem(STORAGE_KEYS.AUTH_REDIRECT, returnTo);
    }
  }, [status, location.pathname, location.search, location.hash]);

  if (status === 'loading') {
    return <Loader text="Loading..." />;
  }
  if (status === 'error') {
    return <Navigate to={ROUTE_PATHS.UNAUTHORIZED} replace />;
  }
  if (status !== 'authenticated') {
    return <Navigate to={ROUTE_PATHS.LOGIN} replace />;
  }

  // Group-based gate (coarse-grained, current default).
  if (requiredGroups && requiredGroups.length > 0) {
    const hasRequiredGroup = requiredGroups.some((g) => user?.groups?.includes(g));
    if (!hasRequiredGroup) {
      return <AccessDenied />;
    }
  }

  // Only enforce roles when specific requiredRoles are declared.
  // Allows any authenticated user through by default — KC role assignment
  // may lag behind authentication during early onboarding (Sergio, 2026-05-08).
  if (requiredRoles && requiredRoles.length > 0) {
    const hasRequiredRole = requiredRoles.some((role) => user?.roles?.includes(role));
    if (!hasRequiredRole) {
      return <AccessDenied />;
    }
  }

  return <>{children}</>;
};
