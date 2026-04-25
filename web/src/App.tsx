import React from 'react';

import { useTokenRefresh } from './auth/hooks/useTokenRefresh';
import FloatingVideoPreview from './components/FloatingVideoPreview';
import AppRouter from './router';

const App: React.FC = () => {
  useTokenRefresh();
  return (
    <div className="app-root h-full min-h-screen-dynamic w-full flex flex-col overflow-hidden">
      <AppRouter />
      <FloatingVideoPreview />
    </div>
  );
};

export default App;
