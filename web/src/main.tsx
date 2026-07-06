import React from "react";
import ReactDOM from "react-dom/client";

import "./monaco-env";
import "./stores/canvasHostStore";
import App from "./App";
import { AuthProvider } from "./auth/context/AuthProvider";
import { ProjectsProvider } from "./contexts/ProjectsContext";
import { ThemeProvider } from "./theme";

import "./styles/index.scss";

// Dev-only: define triggerJourneyEvent on window immediately so it's never "not defined".
// The real implementation is set when the Journey/Strategy page mounts (AppShell).
if (import.meta.env.DEV) {
  const injectMcpUiStub = (payload: unknown) => {
    if (payload == null || typeof payload !== "object") {
      console.warn(
        "[__injectMcpUI] Expected an MCP UI payload object. Example: window.__injectMcpUI({ responseType: 'ui', uiKind: 'inputForm', data: { fields: [] } })",
      );
      return;
    }
    window.dispatchEvent(
      new CustomEvent("inject-mcp-ui", {
        detail: { payload },
      }),
    );
  };

  (
    window as unknown as Window & { __injectMcpUI: typeof injectMcpUiStub }
  ).__injectMcpUI = injectMcpUiStub;
  if (typeof globalThis !== "undefined") {
    (
      globalThis as unknown as Window & {
        __injectMcpUI: typeof injectMcpUiStub;
      }
    ).__injectMcpUI = injectMcpUiStub;
  }

  const stub = async (payload: unknown) => {
    const impl = (
      window as Window & {
        __triggerJourneyEventImpl?: (p: unknown) => Promise<void>;
      }
    ).__triggerJourneyEventImpl;
    if (impl) return impl(payload);
    console.warn(
      '[triggerJourneyEvent] Open the Journey/Strategy page first, then call e.g. window.triggerJourneyEvent({ event: "journey_creation", id: "1b6931e3-ad07-4298-aa19-4cf25845f117", message: "Journey created successfully" })',
    );
  };
  (
    window as unknown as Window & { triggerJourneyEvent: typeof stub }
  ).triggerJourneyEvent = stub;
  if (typeof globalThis !== "undefined") {
    (
      globalThis as unknown as Window & { triggerJourneyEvent: typeof stub }
    ).triggerJourneyEvent = stub;
  }

  // Dev-only: define triggerProjectConfiguration on window immediately so it's never "not defined".
  // The real implementation is set when the Canvas component mounts.
  const projectConfigStub = (action: "show" | "toggle" = "show") => {
    const impl = (
      window as Window & {
        triggerProjectConfiguration?: (a: "show" | "toggle") => void;
      }
    ).triggerProjectConfiguration;
    if (impl) return impl(action);
    console.warn(
      '[triggerProjectConfiguration] Open the Journey/Strategy page first, then call e.g. window.triggerProjectConfiguration("show") or window.triggerProjectConfiguration("toggle")',
    );
  };
  (
    window as unknown as Window & {
      triggerProjectConfiguration: typeof projectConfigStub;
    }
  ).triggerProjectConfiguration = projectConfigStub;
  if (typeof globalThis !== "undefined") {
    (
      globalThis as unknown as Window & {
        triggerProjectConfiguration: typeof projectConfigStub;
      }
    ).triggerProjectConfiguration = projectConfigStub;
  }

  // Dev-only: stub so loadMockJourneyDraft is never "not defined". Real impl overwrites this when JourneyFlowChannelProvider mounts (e.g. on playground).
  (
    window as unknown as Window & { loadMockJourneyDraft: () => void }
  ).loadMockJourneyDraft = () => {
    console.warn(
      "[loadMockJourneyDraft] Open the Journey/Strategy (playground) page first so the canvas is mounted, then call window.loadMockJourneyDraft() again.",
    );
  };

  // Dev-only: stub so window.navigateToJourney is never "not defined".
  // Real impl is set when JourneyPage mounts.
  // Usage: window.navigateToJourney("journey-uuid")
  //        window.navigateToJourney("journey-uuid", "chat-session-uuid")
  const navigateToJourneyStub = (journeyId: string, sessionId?: string) => {
    const impl = (
      window as Window & {
        __navigateToJourneyImpl?: (journeyId: string, sessionId?: string) => void;
      }
    ).__navigateToJourneyImpl;
    if (impl) return impl(journeyId, sessionId);
    console.warn(
      '[navigateToJourney] Open the Playground (/playground) first, then call e.g. window.navigateToJourney("your-journey-id")',
    );
  };
  (
    window as unknown as Window & { navigateToJourney: typeof navigateToJourneyStub }
  ).navigateToJourney = navigateToJourneyStub;
}

const rootElement = document.getElementById("root");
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
    </React.StrictMode>,
  );
}
