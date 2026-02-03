import React from 'react';

import { useSyncRightPanelToUrl } from '../hooks/useSyncRightPanelToUrl';

/**
 * Syncs Right Panel state with URL search params (panel, stepId, phaseId).
 * Renders nothing; must be mounted inside RightPanelProvider and a Router.
 */
const RightPanelUrlSync: React.FC = () => {
  useSyncRightPanelToUrl();
  return null;
};

export default RightPanelUrlSync;
