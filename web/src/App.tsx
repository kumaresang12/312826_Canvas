import React from 'react';
import { useRoutes } from 'react-router-dom';

import { useTokenRefresh } from './auth/hooks/useTokenRefresh';
import { routes } from './router/routes';
import './styles/index.css';
import './styles/app.scss';

/**
 * Main App Component
 * Initializes the router and global styles
 */
const App: React.FC = () => {
  // Enable automatic token refresh
  useTokenRefresh();

  const routing = useRoutes(routes);

  return <>{routing}</>;
};

export default App;
