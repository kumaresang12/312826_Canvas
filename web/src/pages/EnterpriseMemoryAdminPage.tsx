import React from 'react';

import { EnterpriseMemoryAdminDashboard } from '../components/dashboard/EnterpriseMemoryAdminDashboard';

const EnterpriseMemoryAdminPage: React.FC = () => {
  return (
    <div className="h-full min-h-0 w-full overflow-hidden bg-bg-default">
      <EnterpriseMemoryAdminDashboard />
    </div>
  );
};

export default EnterpriseMemoryAdminPage;
