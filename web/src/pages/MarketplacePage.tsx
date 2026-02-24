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
    <div className="h-full w-full">
      <AgentMarketplacePanel onBack={handleBack} />
    </div>
  );
};

export default MarketplacePage;
