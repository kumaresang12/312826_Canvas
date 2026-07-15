import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Design-system FOUNDATION (tokens + Tailwind utilities), imported once. Component
// CSS (e.g. the landing page) travels with each component automatically. Without
// this foundation import the app renders unstyled.
import '@riai/canvas-ui/styles';
// Legacy web sources (via @ alias) import react-i18next; init before App renders.
import '@/i18n/config';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
