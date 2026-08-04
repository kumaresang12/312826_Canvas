import React from 'react';
import type { PluginModule } from '@riai/canvas-contracts';

const DashboardPage = React.lazy(() =>
  import('./DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const AmsPage = React.lazy(() =>
  import('./AmsPage').then((m) => ({ default: m.AmsPage })),
);
const WorklistPage = React.lazy(() =>
  import('./WorklistPage').then((m) => ({ default: m.WorklistPage })),
);
const UserDashboardPage = React.lazy(() =>
  import('./UserDashboardPage').then((m) => ({ default: m.UserDashboardPage })),
);
const EnterpriseMemoryPage = React.lazy(() =>
  import('./EnterpriseMemoryPage').then((m) => ({ default: m.EnterpriseMemoryPage })),
);
const EnterpriseMemoryRedirect = React.lazy(() =>
  import('./EnterpriseMemoryRedirect').then((m) => ({
    default: m.EnterpriseMemoryRedirect,
  })),
);

// All dashboard routes share /home/dashboard prefix so AppLayout renders the
// tab bar for the whole context. Clicking a tile in DashboardGallery navigates
// to one of these sub-paths, which opens it as a sibling tab.
const dashboardPlugin: PluginModule = {
  id: 'riai-dashboard',
  routeManifest: {
    guestId: 'riai-dashboard',
    basePath: '/home/dashboard',
    routes: [
      {
        path: '/home/dashboard',
        component: DashboardPage,
        contentChrome: 'tabular',
        layout: 'standard',
      },
      {
        path: '/home/dashboard/ams-incidents',
        component: AmsPage,
        contentChrome: 'tabular',
        layout: 'standard',
      },
      {
        path: '/home/dashboard/worklist',
        component: WorklistPage,
        contentChrome: 'tabular',
        layout: 'standard',
      },
      {
        path: '/home/dashboard/user-dashboard',
        component: UserDashboardPage,
        contentChrome: 'tabular',
        layout: 'standard',
      },
      {
        path: '/home/dashboard/enterprise-memory-admin',
        component: EnterpriseMemoryPage,
        contentChrome: 'tabular',
        layout: 'standard',
      },
      // Legacy / deep-link path — land in the dashboard tab workspace.
      {
        path: '/home/enterprise-memory-admin',
        component: EnterpriseMemoryRedirect,
        contentChrome: 'tabular',
        layout: 'standard',
      },
    ],
  },
};

export default dashboardPlugin;
