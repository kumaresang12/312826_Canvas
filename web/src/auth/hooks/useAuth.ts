import { useNavigate } from 'react-router-dom';

import { ROUTE_PATHS } from '../../router/paths';
import { clearTokens, getCurrentUser } from '../authUtils';

export function useAuth() {
  const navigate = useNavigate();

  const logout = () => {
    clearTokens();
    navigate(ROUTE_PATHS.LOGOUT);
  };

  return {
    logout,
    user: getCurrentUser(),
  };
}
