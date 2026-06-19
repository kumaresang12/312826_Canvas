import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { usePluginReady } from './hooks/usePluginReady';
import { AppRoutes } from './router/routes';
import { DevPanel } from './components/DevPanel/DevPanel';

const App: React.FC = () => {
  const { isPluginReady, pluginError } = usePluginReady();

  if (!isPluginReady) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100vh',
          background: 'var(--riai-surface)',
        }}
      >
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 32, marginBottom: 12 }}>🚀</div>
          <p style={{ color: 'var(--riai-text-secondary)', fontSize: 14 }}>
            Loading Canvas...
          </p>
        </div>
      </div>
    );
  }

  if (pluginError) {
    console.warn('[App] Non-blocking plugin error:', pluginError);
  }

  return (
    <BrowserRouter>
      <AppRoutes />
      {import.meta.env.DEV && <DevPanel />}
    </BrowserRouter>
  );
};

export default App;
