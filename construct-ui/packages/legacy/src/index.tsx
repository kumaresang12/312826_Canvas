// Legacy plugin — hosts the entire pre-migration RIAI `web` app as ONE Canvas plugin.
//
// It registers a single catch-all `*` route. Thanks to the shell's overridable-builtins
// capability (computeBuiltinVisibility), a `*` plugin route suppresses the framework's
// default home/profile/404 and owns the whole path space. Because it's a single mounted
// component, the legacy app's providers (Auth/Projects/Theme) persist across navigation.
//
// bypassLayout is false when VITE_NEW_SIDEBAR !== 'false' — shell owns chrome.
// Set VITE_NEW_SIDEBAR=false to roll back to legacy chrome (bypassLayout: true).
//
// LegacyApp is React.lazy so the (heavy) legacy bundle is code-split and only fetched when
// a legacy route is actually visited — not at boot.
//
// STRANGLER: as pages are extracted into standalone @riai/canvas-* plugins, each new plugin claims
// its specific path (e.g. `/agents`), which beats this `*` automatically. This plugin shrinks
// until it's empty and can be deleted with web/.
import React from 'react';
import type { PluginModule } from '@riai/canvas-contracts';
import { isLegacySidebarEnabled } from './isLegacySidebarEnabled';

// These global stylesheets must be imported eagerly (outside the React.lazy boundary) so they
// are available on any first-load route — including extracted plugins like /home/dashboard that
// render web/ components but never trigger the legacy chunk themselves.
import './styles/legacy.css';
import '@/styles/index.scss';

const LegacyApp = React.lazy(() =>
  import('./LegacyApp').then((m) => ({ default: m.LegacyApp })),
);

const legacyPlugin: PluginModule = {
  id: 'legacy-web',
  routeManifest: {
    guestId: 'legacy-web',
    basePath: '/',
    routes: [{
      path: '*',
      component: LegacyApp,
      bypassLayout: isLegacySidebarEnabled(),
    }],
  },
};

export default legacyPlugin;
