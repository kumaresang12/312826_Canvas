import { useNavigate, useLocation } from 'react-router-dom';

import { ROUTE_PATHS, type RoutePath } from '../router/routes';

/**
 * Custom hook for navigation with type-safe route paths
 */
export const useNavigation = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const goTo = (path: RoutePath) => {
    navigate(path);
  };

  const goBack = () => {
    navigate(-1);
  };

  const goForward = () => {
    navigate(1);
  };

  const isActive = (path: RoutePath) => {
    return location.pathname === path;
  };

  return {
    goTo,
    goBack,
    goForward,
    isActive,
    currentPath: location.pathname as RoutePath,
    ROUTE_PATHS,
  };
};
