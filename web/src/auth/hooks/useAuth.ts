import { getCurrentUser } from '../authUtils';

export interface AuthContextValue {
  user: {
    id: string;
    email: string | undefined;
    name: string;
  } | null;
  logout: () => void;
}

/**
 * Hook to get the current authenticated user.
 * This is used by legacy web components.
 * 
 * When running under construct-ui, this is redirected to the construct-ui shim
 * which uses the Canvas shell's auth. When running standalone, it uses
 * getCurrentUser() from localStorage tokens.
 */
export function useAuth(): AuthContextValue {
  const user = getCurrentUser();

  const logout = () => {
    // In a real BFF cookie-based auth, this would call an endpoint
    // For now, we clear tokens from localStorage
    localStorage.removeItem('access_token');
    localStorage.removeItem('id_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('expires_at');
    window.location.href = '/logout';
  };

  return {
    user: user ? {
      id: user.id,
      email: user.email,
      name: user.name,
    } : null,
    logout,
  };
}
