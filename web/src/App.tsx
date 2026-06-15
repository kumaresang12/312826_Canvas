import React from 'react';

import { CanvasAuthBridge } from './auth/components/CanvasAuthBridge';
import FloatingVideoPreview from './components/FloatingVideoPreview';
import AppRouter from './router';

const App: React.FC = () => {
  return (
    <div className="app-root h-full min-h-screen-dynamic w-full flex flex-col overflow-hidden">
      <CanvasAuthBridge />
      <AppRouter />
      <FloatingVideoPreview />
    </div>
  );
};

export default App;
