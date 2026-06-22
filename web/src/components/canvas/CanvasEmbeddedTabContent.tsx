import React from 'react';

import { CreateAgentPage } from '../agent-creation';
import { MicroFrontendHost } from '../../micro-frontends/MicroFrontendHost';
import type { MicroFrontendId } from '../../micro-frontends/registry';
import Collections from '../../pages/CollectionsPage';
import FavoritesPage from '../../pages/FavoritesPage';
import AgentsPage from '../../pages/AgentsPage';
import ProjectsPage from '../../pages/ProjectsPage';
import AgentMarketplacePanel from '../AgentMarketplacePanel';
import { DashboardGallery } from '../dashboard/DashboardGallery';
import { MarketplaceDashboard } from '../dashboard/MarketplaceDashboard';
import Worklist from '../WorklistView';
import { CANVAS_EMBEDDED_PANEL_HEIGHT } from './constants';
import type { DocTab } from './types';

export interface CanvasEmbeddedTabContentProps {
  activeTab?: DocTab;
  isMarketplaceActive: boolean;
  isCollectionsActive: boolean;
  isProjectsActive: boolean;
  isWorklistActive: boolean;
  isFavoritesActive: boolean;
  isDashboardActive: boolean;
  isUserDashboardActive: boolean;
  activeMicroFrontendId?: MicroFrontendId;
  isAgentsActive: boolean;
  isAgentCreationActive: boolean;
  onCloseMarketplaceTab: () => void;
  onCloseAgentCreationTab: (tabId: string) => void;
  children: React.ReactNode;
}

const embeddedPanelClass = 'w-full overflow-hidden';

export const CanvasEmbeddedTabContent: React.FC<CanvasEmbeddedTabContentProps> = ({
  activeTab,
  isMarketplaceActive,
  isCollectionsActive,
  isProjectsActive,
  isWorklistActive,
  isFavoritesActive,
  isDashboardActive,
  isUserDashboardActive,
  activeMicroFrontendId,
  isAgentsActive,
  isAgentCreationActive,
  onCloseMarketplaceTab,
  onCloseAgentCreationTab,
  children,
}) => {
  if (isMarketplaceActive) {
    return (
      <div className={embeddedPanelClass} style={CANVAS_EMBEDDED_PANEL_HEIGHT}>
        <AgentMarketplacePanel
          onBack={onCloseMarketplaceTab}
          embedded={true}
          showHeader={false}
          headerVariant="compact"
        />
      </div>
    );
  }

  if (isCollectionsActive) {
    return (
      <div className={embeddedPanelClass} style={CANVAS_EMBEDDED_PANEL_HEIGHT}>
        <Collections />
      </div>
    );
  }

  if (isProjectsActive) {
    return (
      <div className={embeddedPanelClass} style={CANVAS_EMBEDDED_PANEL_HEIGHT}>
        <ProjectsPage />
      </div>
    );
  }

  if (isWorklistActive) {
    return (
      <div className={embeddedPanelClass} style={CANVAS_EMBEDDED_PANEL_HEIGHT}>
        <Worklist />
      </div>
    );
  }

  if (isFavoritesActive) {
    return (
      <div className={embeddedPanelClass} style={CANVAS_EMBEDDED_PANEL_HEIGHT}>
        <FavoritesPage />
      </div>
    );
  }

  if (isDashboardActive) {
    return (
      <div
        className={`${embeddedPanelClass} bg-bg-default`}
        style={CANVAS_EMBEDDED_PANEL_HEIGHT}
      >
        <DashboardGallery isCanvasEmbedded />
      </div>
    );
  }

  if (isUserDashboardActive) {
    return (
      <div
        className={`${embeddedPanelClass} bg-bg-default px-[var(--spacing-xl)]`}
        style={CANVAS_EMBEDDED_PANEL_HEIGHT}
      >
        <MarketplaceDashboard />
      </div>
    );
  }

  if (activeMicroFrontendId) {
    return (
      <div
        className={`${embeddedPanelClass} bg-bg-default`}
        style={CANVAS_EMBEDDED_PANEL_HEIGHT}
      >
        <MicroFrontendHost appId={activeMicroFrontendId} />
      </div>
    );
  }

  if (isAgentsActive) {
    return (
      <div className={embeddedPanelClass} style={CANVAS_EMBEDDED_PANEL_HEIGHT}>
        <AgentsPage />
      </div>
    );
  }

  if (isAgentCreationActive) {
    return (
      <div className={embeddedPanelClass} style={CANVAS_EMBEDDED_PANEL_HEIGHT}>
        <CreateAgentPage
          onClose={() => {
            const tabId = activeTab?.id;
            if (tabId) {
              onCloseAgentCreationTab(tabId);
            }
          }}
          onPublish={() => {}}
        />
      </div>
    );
  }

  return <>{children}</>;
};
