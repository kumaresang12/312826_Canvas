import React from 'react';

import { MarketplaceUiPage } from '../micro-frontends/MicroFrontendHost';

/** Sidebar /home/marketplace — loads mkp-ui (neump) Module Federation remote. */
const MarketplacePage: React.FC = () => {
  return <MarketplaceUiPage />;
};

export default MarketplacePage;
