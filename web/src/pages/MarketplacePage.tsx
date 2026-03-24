import React from 'react';
import { useNavigate } from 'react-router-dom';

import AgentMarketplacePanel from '../components/AgentMarketplacePanel';
import { ROUTE_PATHS } from '../router/routes';

const MarketplacePage: React.FC = () => {
  const navigate = useNavigate();

  const handleBack = () => {
    navigate(ROUTE_PATHS.HOME);
  };

  return (
    <div className="w-full h-full min-h-0">
      <AgentMarketplacePanel onBack={handleBack} showHeader={true} headerVariant="full" />
    </div>
  );
};

export default MarketplacePage;
