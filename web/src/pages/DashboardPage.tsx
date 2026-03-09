import React from 'react';

import { MarketplaceDashboard } from '../components/dashboard/MarketplaceDashboard';

const DashboardPage: React.FC = () => {
  return (
    <div className="w-full h-full min-h-0 overflow-hidden bg-transparent">
      <MarketplaceDashboard />
    </div>
  );
};

export default DashboardPage;
