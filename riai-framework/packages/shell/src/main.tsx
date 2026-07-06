import React from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider, ToastProvider } from '@riai/canvas-ui';
import { FlagsContext } from '@riai/canvas-contracts';
import { AuthProvider } from './providers/AuthProvider';
import { PluginRegistryProvider } from './providers/PluginRegistryProvider';
import { getAvailableAdapters } from './auth/Adapters';
import { setAdapter } from './auth/adapterInstance';
import App from './App';
import './index.css';

// Feature flags for the framework's own demo app (consumer apps get this via
// CanvasProvider). Set VITE_CANVAS_FLAGS='{"...":true}' to flip them.
function envFlags(): Record<string, boolean> {
  try {
    return JSON.parse(import.meta.env.VITE_CANVAS_FLAGS ?? '{}') || {};
  } catch {
    return {};
  }
}

async function bootstrap() {
  const adapter = await getAvailableAdapters();
  setAdapter(adapter);

  const container = document.getElementById('root');
  if (!container) throw new Error('[Canvas] Root element #root not found in index.html');

  const root = createRoot(container);
  root.render(
    <React.StrictMode>
      <ThemeProvider initialTheme="reinvention" initialMode="light">
        <FlagsContext.Provider value={envFlags()}>
          <AuthProvider adapter={adapter}>
            <PluginRegistryProvider>
              <ToastProvider>
                <App />
              </ToastProvider>
            </PluginRegistryProvider>
          </AuthProvider>
        </FlagsContext.Provider>
      </ThemeProvider>
    </React.StrictMode>,
  );
}

void bootstrap();
