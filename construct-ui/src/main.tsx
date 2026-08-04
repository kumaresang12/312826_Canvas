import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Design-system FOUNDATION (tokens + Tailwind utilities), imported once. Component
// CSS (e.g. the landing page) travels with each component automatically. Without
// this foundation import the app renders unstyled.
import '@riai/canvas-ui/styles';
import { App } from './App';
import { initTracing } from './tracing';

// Initialise OTel before React mounts so fetch is patched before the first API call.
// Wrapped in try/catch — a tracing failure must never break the app.
try {
  initTracing();
} catch (e) {
  console.warn('[tracing] OTel initialisation failed, continuing without tracing:', e);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
