import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';

import App from './App';
import { AuthProvider } from './auth/context/AuthProvider';
import { ThemeProvider } from './theme';

import './styles/index.scss';

// Dev-only: define triggerJourneyEvent on window immediately so it's never "not defined".
// The real implementation is set when the Journey/Strategy page mounts (AppShell).
if (import.meta.env.DEV) {
  const stub = async (payload: { type?: string; journeyId?: string; phaseId?: string }) => {
    const impl = (window as Window & { __triggerJourneyEventImpl?: typeof stub }).__triggerJourneyEventImpl;
    if (impl) return impl(payload);
    console.warn('[triggerJourneyEvent] Open the Journey/Strategy page first, then call window.triggerJourneyEvent({ type: "journey_created", journeyId: "mock" })');
  };
  (window as Window & { triggerJourneyEvent: typeof stub }).triggerJourneyEvent = stub;
  if (typeof globalThis !== 'undefined') (globalThis as typeof window).triggerJourneyEvent = stub;
}

const rootElement = document.getElementById('root');
if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <BrowserRouter>
        <ThemeProvider initialTenant="default" initialMode="light">
          <AuthProvider>
            <App />
          </AuthProvider>
        </ThemeProvider>
      </BrowserRouter>
    </React.StrictMode>
  );
}
