// Shim for web/src/auth/components/ProtectedRoute — gates purely on the shell's auth
// state. The shell (CanvasProvider) already handles the login redirect for
// unauthenticated users and route-level authz via the plugin manifest's requiredGroups,
// so this shim drops web's bespoke role check (web's version redirected to /unauthorized
// when user.roles was empty — which the shell models as `groups`, not `roles`).
import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth as useShellAuth } from '@riai/canvas-contracts';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredRoles?: string[];
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children }) => {
  const { isAuthenticated, state } = useShellAuth();
  console.log('ProtectedRoute auth state: ', { isAuthenticated, state });
  // CanvasProvider's InitGate normally blocks render until auth has loaded.
  if (state === 'loading') return null;
  // Not authenticated → send to the legacy login landing ('/', the "Login with SSO"
  // page). With autoLogin={false} the shell doesn't auto-bounce, so this is how a
  // deep-linked unauthenticated user reaches the landing (like web's old behaviour).
  console.log('Status after loading: ', isAuthenticated, state);
  if (!isAuthenticated) return <Navigate to="/" replace />;

  return <>{children}</>;
};
