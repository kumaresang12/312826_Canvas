import React from 'react';
import type { PluginModule } from '@riai/canvas-contracts';
import { isLegacySidebarEnabled } from '../../legacy/src/isLegacySidebarEnabled';

// Lazy split — the canvas workspace is heavy (Monaco, chat, strategy flow).
// Only fetched when /playground is first visited.
const CanvasPage = React.lazy(() =>
  import('./CanvasPage').then((m) => ({ default: m.CanvasPage })),
);

// Registers /playground and /playground/:chatSessionId as explicit shell routes.
// These beat the legacy catch-all ('*') so the canvas renders via this plugin,
// not through LegacyApp, giving us a clean control point for sizing + chrome.
//
// New shell: contentChrome tabular — AppTabBar + shell sidebar.
// VITE_NEW_SIDEBAR=false: bypassLayout so construct AppTabBar is not drawn
// (prefer unregistering via shouldDeferPluginToLegacy; this is belt-and-suspenders).
const legacyChrome = isLegacySidebarEnabled();

const canvasPlugin: PluginModule = {
  id: 'riai-canvas-playground',
  routeManifest: {
    guestId: 'riai-canvas-playground',
    basePath: '/playground',
    routes: [
      {
        path: '/playground',
        component: CanvasPage,
        ...(legacyChrome ? { bypassLayout: true } : { contentChrome: 'tabular' as const }),
      },
      {
        path: '/playground/:chatSessionId',
        component: CanvasPage,
        ...(legacyChrome ? { bypassLayout: true } : { contentChrome: 'tabular' as const }),
      },
    ],
  },
};

export default canvasPlugin;
