import React from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation } from 'react-router-dom';

import Loader from '../../components/Loader';
import { ROUTE_PATHS } from '../../router/paths';
import { STORAGE_KEYS } from '../authUtils';
import { useAuth } from '../hooks/useAuth';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredRoles?: string[];
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, requiredRoles }) => {
  const { status, user } = useAuth();
  const location = useLocation();
  const { t } = useTranslation('pages');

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
    return <Loader textKey="loading?.default" />;
  }
  if (status === 'error') {
    return <Navigate to={ROUTE_PATHS.UNAUTHORIZED} replace />;
  }
  if (status !== 'authenticated') {
    return <Navigate to={ROUTE_PATHS.LOGIN} replace />;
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
            <h2 className="mb-4 text-xl font-semibold text-red-600">{t('unauthorized?.title')}</h2>
            <p className="text-gray-700">{t('unauthorized?.pageDescription')}</p>
          </div>
        </div>
      );
    }
  }

  return <>{children}</>;
};
