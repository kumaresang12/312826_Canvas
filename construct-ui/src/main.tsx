import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

// Sync Vite-processed env vars into window.__CANVAS_CONFIG__ before the
// canvas-shell reads them. The pre-built shell cannot read construct-ui's
// import.meta.env directly; this bridge lets .env.local drive auth mode
// without needing to edit public/config.js (which K8s overwrites in prod).
{
  type WinConfig = { __CANVAS_CONFIG__?: Record<string, string> };
  const w = window as WinConfig;
  w.__CANVAS_CONFIG__ = { ...w.__CANVAS_CONFIG__ };
  const authMode = import.meta.env.VITE_CANVAS_AUTH as string | undefined;
  if (authMode) w.__CANVAS_CONFIG__.VITE_CANVAS_AUTH = authMode;

  // Pre-seed user ID so the notification bell uses the right identity from startup.
  // In local dev set VITE_USER_ID=user-042 to match CP's DEV_USER_UID at :5175.
  const userId = import.meta.env.VITE_USER_ID as string | undefined;
  if (userId) {
    (w as unknown as { __RIAI_CONFIG__?: Record<string, string> }).__RIAI_CONFIG__ = {
      ...((w as unknown as { __RIAI_CONFIG__?: Record<string, string> }).__RIAI_CONFIG__ ?? {}),
      VITE_USER_ID: userId,
    };
  }
}
// Design-system FOUNDATION (tokens + Tailwind utilities), imported once. Component
// CSS (e.g. the landing page) travels with each component automatically. Without
// this foundation import the app renders unstyled.
import '@riai/canvas-ui/styles';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
