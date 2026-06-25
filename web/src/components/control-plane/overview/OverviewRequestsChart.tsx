import React from 'react';

import { MOCK_REQUESTS_OVER_TIME } from '../../../mocks/controlPlane/mockOverview';
import AreaChart from '../shared/charts/AreaChart';

export default function OverviewRequestsChart() {
  const xData = MOCK_REQUESTS_OVER_TIME.map((p) => p.label);
  const data = MOCK_REQUESTS_OVER_TIME.map((p) => p.value);

  return (
    <AreaChart
      xData={xData}
      series={[{ name: 'Requests', data, color: '#6366f1' }]}
      chartStyle={{ height: 260, width: '100%' }}
      yAxisFormatter={(v) => `${(v / 1000).toFixed(0)}K`}
    />
  );
}
