import React from 'react';
import { useRoutes } from 'react-router-dom';

import { useTokenRefresh } from './auth/hooks/useTokenRefresh';
import { routes } from './router/routes';

const App: React.FC = () => {
  useTokenRefresh(); // keep token refresh hook
  const routing = useRoutes(routes);
  return <>{routing}</>;
};

export default App;
