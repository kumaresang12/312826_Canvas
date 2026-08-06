import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import type { PluginModule } from '@riai/canvas-contracts';

/**
 * Old `/agents/studio` bookmarks → `/home/agents/studio` under legacy Layout.
 * Forwards search (`?agentId=`) and location state like list → studio navigation.
 */
const RedirectToHomeAgentStudio: React.FC = () => {
  const location = useLocation();
  return (
    <Navigate
      to={`/home/agents/studio${location.search}`}
      replace
      state={location.state}
    />
  );
};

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
