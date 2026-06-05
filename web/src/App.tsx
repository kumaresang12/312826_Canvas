import React from 'react';

import { BrandingDevToggle } from './components/BrandingDevToggle';
import FloatingVideoPreview from './components/FloatingVideoPreview';
import AppRouter from './router';

const App: React.FC = () => {
  return (
    <div className="app-root h-full min-h-screen-dynamic w-full flex flex-col overflow-hidden">
      <AppRouter />
      <FloatingVideoPreview />
      <BrandingDevToggle />
    </div>
  );
};

export default App;
