import React from 'react';
import { MarketplaceDashboard } from '../components/dashboard/MarketplaceDashboard';

const LegacyDashboardPage: React.FC = () => {
  return (
    <div className="w-full h-full min-h-0 bg-bg-default">
      <MarketplaceDashboard />
    </div>
  );
};

export default LegacyDashboardPage;
