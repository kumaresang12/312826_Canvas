import React from 'react';
import type { PluginModule } from '@riai/canvas-contracts';

const ServiceIntelligencePage = React.lazy(() =>
  import('./ServiceIntelligencePage').then((module) => ({
    default: module.ServiceIntelligencePage,
  })),
);

const serviceIntelligencePlugin: PluginModule = {
  id: 'service-intelligence',
  routeManifest: {
    guestId: 'service-intelligence',
    basePath: '/home/service-intelligence',
    routes: [
      {
        path: '/home/service-intelligence',
        component: ServiceIntelligencePage,
        contentChrome: 'tabular',
        layout: 'standard',
      },
    ],
  },
};

export default serviceIntelligencePlugin;