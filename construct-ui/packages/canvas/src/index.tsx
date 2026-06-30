import React from 'react';
import type { PluginModule } from '@riai/canvas-contracts';

// Lazy split — the canvas workspace is heavy (Monaco, chat, strategy flow).
// Only fetched when /playground is first visited.
const CanvasPage = React.lazy(() =>
  import('./CanvasPage').then((m) => ({ default: m.CanvasPage })),
);

// Registers /playground and /playground/:chatSessionId as explicit shell routes.
// These beat the legacy catch-all ('*') so the canvas renders via this plugin,
// not through LegacyApp, giving us a clean control point for sizing + chrome.
//
// bypassLayout: false — shell sidebar stays visible.
// contentChrome: 'page' — no shell card frame or tab bar (canvas manages its own chrome).
const canvasPlugin: PluginModule = {
  id: 'riai-canvas-playground',
  routeManifest: {
    guestId: 'riai-canvas-playground',
    basePath: '/playground',
    routes: [
      {
        path: '/playground',
        component: CanvasPage,
        contentChrome: 'tabular',
      },
      {
        path: '/playground/:chatSessionId',
        component: CanvasPage,
        contentChrome: 'tabular',
      },
    ],
  },
};

export default canvasPlugin;
