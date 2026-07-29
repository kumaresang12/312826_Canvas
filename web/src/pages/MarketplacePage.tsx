import React from 'react';

import { MarketplaceUiPage } from '../micro-frontends/MicroFrontendHost';
import { MarketplacePersonaControl } from '../micro-frontends/MarketplacePersonaControl';

/** Sidebar /home/marketplace — loads mkp-ui (neump) Module Federation remote. */
const MarketplacePage: React.FC = () => {
  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden">
      <div className="flex shrink-0 items-center justify-end border-b border-border-light bg-bg-white px-3 py-1.5">
        <MarketplacePersonaControl />
      </div>
      <div className="min-h-0 flex-1 overflow-hidden">
        <MarketplaceUiPage />
      </div>
    </div>
  );
};

export default MarketplacePage;
