import React from "react";

import { AmsIncidentDashboard } from "../components/dashboard/AmsIncidentDashboard";

const AmsDashboardPage: React.FC = () => {
  return (
    <div className="h-full min-h-0 min-w-0 w-full overflow-hidden">
      <AmsIncidentDashboard />
    </div>
  );
};

export default AmsDashboardPage;
