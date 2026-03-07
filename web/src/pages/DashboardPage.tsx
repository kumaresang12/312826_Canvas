import React from 'react';

import { MarketplaceDashboard } from '../components/dashboard/MarketplaceDashboard';

const DashboardPage: React.FC = () => {
  return (
    <div className="w-full h-full overflow-auto">
      <MarketplaceDashboard />
    </div>
  );
};

export default DashboardPage;
