import { lazy } from 'react';
import type { PluginModule } from '@riai/canvas-contracts';

const AmsDashboardPage = lazy(() => import('./pages/AmsDashboardPage'));

const plugin: PluginModule = {
  id: 'ams-dashboard',
  routeManifest: {
    guestId: 'ams-dashboard',
    basePath: '/home/ams-incidents',
    routes: [
      {
        path: '/home/ams-incidents',
        component: AmsDashboardPage,
        bypassLayout: true,
      },
    ],
  },
};

export default plugin;

if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).PluginModule = plugin;
}
