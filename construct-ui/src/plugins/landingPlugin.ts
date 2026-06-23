import React from 'react';
import type { PluginModule } from '@riai/canvas-contracts';

// Lazily import so the landing bundle is only fetched when '/' is visited and
// the user is unauthenticated (CanvasLandingPage redirects away immediately if
// they are already logged in).
const AppLandingPage = React.lazy(() =>
  import('../components/AppLandingPage').then((m) => ({ default: m.AppLandingPage })),
);

/**
 * Landing / splash page plugin.
 *
 * Claims the root path '/' with bypassLayout: true so the full-screen splash
 * renders without shell chrome (sidebar / header). Authenticated users are
 * redirected to their home by CanvasLandingPage before the page paints.
 *
 * This path beats the legacy catch-all '*', so the new landing replaces the
 * old web/src/pages/LoginPage.tsx for the root route.
 */
const landingPlugin: PluginModule = {
  id: 'riai-landing',
  routeManifest: {
    guestId: 'riai-landing',
    basePath: '/',
    routes: [
      {
        path: '/',
        component: AppLandingPage,
        bypassLayout: true,
      },
    ],
  },
};

export default landingPlugin;
