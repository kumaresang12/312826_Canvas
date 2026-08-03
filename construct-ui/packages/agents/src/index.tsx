import React from 'react';
import { Navigate } from 'react-router-dom';
import type { PluginModule } from '@riai/canvas-contracts';

/**
 * Old `/agents/studio` bookmarks → `/home/agents/studio` under legacy Layout
 * so Create Agent keeps the Reinvention app sidebar (same as the Agents list).
 */
const RedirectToHomeAgentStudio: React.FC = () => (
  <Navigate to="/home/agents/studio" replace />
);

/**
 * Agents plugin — studio UI lives under legacy `/home` chrome.
 * This route only redirects so Canvas AppSidebar is never shown for studio.
 */
const agentsPlugin: PluginModule = {
  id: 'agents',
  routeManifest: {
    guestId: 'agents',
    basePath: '/agents',
    routes: [
      {
        path: '/agents/studio',
        component: RedirectToHomeAgentStudio,
        bypassLayout: true,
      },
    ],
  },
};

export default agentsPlugin;
