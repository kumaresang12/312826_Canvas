import React from 'react';
import ReactDOM from 'react-dom/client';

import App from './App';
import { AuthProvider } from './auth/context/AuthProvider';
import { ProjectsProvider } from './contexts/ProjectsContext';
import { ThemeProvider } from './theme';
import { registerDevCanvasTriggers } from './utils/devCanvasTrigger';
import { registerFileDownloadTrigger } from './utils/fileEvent';

import './styles/vendors.css';
import './styles/index.scss';

// Dev-only: define triggerJourneyEvent on window immediately so it's never "not defined".
// The real implementation is set when the Journey/Strategy page mounts (AppShell).
if (import.meta.env.DEV) {
  const stub = async (payload: unknown) => {
    const impl = (window as Window & { __triggerJourneyEventImpl?: (p: unknown) => Promise<void> })
      .__triggerJourneyEventImpl;
    if (impl) return impl(payload);
    console.warn(
      '[triggerJourneyEvent] Open the Journey/Strategy page first, then call e.g. window.triggerJourneyEvent({ event: "journey_creation", id: "1b6931e3-ad07-4298-aa19-4cf25845f117", message: "Journey created successfully" })'
    );
  };
  (window as unknown as Window & { triggerJourneyEvent: typeof stub }).triggerJourneyEvent = stub;
  if (typeof globalThis !== 'undefined') {
    (globalThis as unknown as Window & { triggerJourneyEvent: typeof stub }).triggerJourneyEvent =
      stub;
  }

  // Dev-only: define triggerProjectConfiguration on window immediately so it's never "not defined".
  // The real implementation is set when the Canvas component mounts.
  const projectConfigStub = (action: 'show' | 'toggle' = 'show') => {
    const impl = (
      window as Window & { triggerProjectConfiguration?: (a: 'show' | 'toggle') => void }
    ).triggerProjectConfiguration;
    if (impl) return impl(action);
    console.warn(
      '[triggerProjectConfiguration] Open the Journey/Strategy page first, then call e.g. window.triggerProjectConfiguration("show") or window.triggerProjectConfiguration("toggle")'
    );
  };
  (
    window as unknown as Window & { triggerProjectConfiguration: typeof projectConfigStub }
  ).triggerProjectConfiguration = projectConfigStub;
  if (typeof globalThis !== 'undefined') {
    (
      globalThis as unknown as Window & { triggerProjectConfiguration: typeof projectConfigStub }
    ).triggerProjectConfiguration = projectConfigStub;
  }

  // Dev-only: stub so __injectMcpUI is never "not defined". Real impl is set when AppShell mounts.
  (window as unknown as Record<string, unknown>).__injectMcpUI = (payload: unknown) => {
    console.warn(
      '[__injectMcpUI] Open a chat tab first. Then call e.g.:\n' +
        'window.__injectMcpUI({responseType:"ui",uiKind:"button",data:{fields:[{type:"button",label:"Strategy Blueprint",action:"view"}]}})',
      '\nReceived:', payload,
    );
  };

  // Dev-only: stub so loadMockJourneyDraft is never "not defined". Real impl overwrites this when JourneyFlowChannelProvider mounts (e.g. on playground).
  (window as unknown as Window & { loadMockJourneyDraft: () => void }).loadMockJourneyDraft =
    () => {
      console.warn(
        '[loadMockJourneyDraft] Open the Journey/Strategy (playground) page first so the canvas is mounted, then call window.loadMockJourneyDraft() again.'
      );
    };

  // Register canvas MCP demo triggers: __triggerMcpDashboard / __triggerMcpCanvas
  registerDevCanvasTriggers();
  // Register file download demo trigger: __triggerFileDownload
  registerFileDownloadTrigger();
}

const rootElement = document.getElementById('root');
if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <ThemeProvider initialTenant="default" initialMode="light">
        <AuthProvider>
          <ProjectsProvider>
            <App />
          </ProjectsProvider>
        </AuthProvider>
      </ThemeProvider>
    </React.StrictMode>
  );
}
