import React from 'react';

import AgentMarketplacePanel from './AgentMarketplacePanel';

const MarketplacePage: React.FC = () => {
  return (
    <div className="w-full h-full min-h-0">
      <AgentMarketplacePanel showHeader={true} headerVariant="full" />
    </div>
  );
};

export default MarketplacePage;
