import React from 'react';

import { DashboardGallery } from '../components/dashboard/DashboardGallery';

const DashboardPage: React.FC = () => {
  return (
    <div className="h-full min-h-0 min-w-0 w-full overflow-hidden">
      <DashboardGallery />
    </div>
  );
};

export default DashboardPage;
