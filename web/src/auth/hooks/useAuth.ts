import { useNavigate } from 'react-router-dom';

import { ROUTE_PATHS } from '../../router/paths';
import { clearTokens, getCurrentUser } from '../authUtils';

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
  const navigate = useNavigate();
  const user = getCurrentUser();

  const logout = () => {
    clearTokens();
    navigate(ROUTE_PATHS.LOGOUT);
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
