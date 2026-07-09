import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// @riai/canvas-ui ships its compiled design-system CSS separately (built with
// injectStyle:false) — consumers must import it explicitly. Without this the app
// renders unstyled.
// import '@riai/canvas-ui/styles';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
