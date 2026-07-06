import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';

// Dev-only window stubs — mirror web/src/main.tsx so helpers work in the construct-ui shell too.
// Real implementations are wired by components (e.g. JourneyPage sets __navigateToJourneyImpl).
if (import.meta.env.DEV) {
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

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
