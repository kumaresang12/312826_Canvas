import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';

import Loader from '../../components/Loader';
import { ROUTE_PATHS } from '../../router/routes';
import { STORAGE_KEYS } from '../authUtils';
import { useAuth } from '../hooks/useAuth';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredRoles?: string[];
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, requiredRoles }) => {
  const { status, user } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return <Loader text="Loading..." />;
  }
  if (status === 'error') {
    return <Navigate to={ROUTE_PATHS.UNAUTHORIZED} replace />;
  }
  if (status !== 'authenticated') {
    // Save current location for redirect after login
    localStorage.setItem(STORAGE_KEYS.AUTH_REDIRECT, location.pathname);
    return <Navigate to={ROUTE_PATHS.LOGIN} replace />;
  }

  // Only enforce roles when specific requiredRoles are declared.
  // Allows any authenticated user through by default — KC role assignment
  // may lag behind authentication during early onboarding (Sergio, 2026-05-08).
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
