import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Design-system FOUNDATION (tokens + Tailwind utilities), imported once. Component
// CSS (e.g. the landing page) travels with each component automatically. Without
// this foundation import the app renders unstyled.
import '@riai/canvas-ui/styles';
// Bundled-plugin CSS (e.g. the projects plugin) travels with @riai/canvas-shell —
// its build extracts the plugins' component styles into this stylesheet.
import '@riai/canvas-shell/styles';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
