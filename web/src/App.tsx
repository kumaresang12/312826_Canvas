import React from 'react';

import { useTokenRefresh } from './auth/hooks/useTokenRefresh';
import AppRouter from './router';

const App: React.FC = () => {
  useTokenRefresh();
  return <AppRouter />;
};

export default App;
