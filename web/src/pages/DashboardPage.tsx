import React from 'react';

import { MarketplaceDashboard } from '../components/dashboard/MarketplaceDashboard';

const DashboardPage: React.FC = () => {
  return (
    <div className="h-full min-h-0 min-w-0 w-full overflow-hidden">
      <MarketplaceDashboard />
    </div>
  );
};

export default DashboardPage;
