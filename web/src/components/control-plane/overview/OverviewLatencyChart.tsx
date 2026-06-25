import React from 'react';

import { MOCK_LATENCY_DISTRIBUTION } from '../../../mocks/controlPlane/mockOverview';
import BarChart from '../shared/charts/BarChart';

export default function OverviewLatencyChart() {
  const xData = MOCK_LATENCY_DISTRIBUTION.map((d) => d.bucket);
  const data = MOCK_LATENCY_DISTRIBUTION.map((d) => d.count);

  return (
    <BarChart
      xData={xData}
      series={[{ name: 'Traces', data, color: '#6366f1' }]}
      chartStyle={{ height: 240, width: '100%' }}
      yAxisFormatter={(v) => `${(v / 1000).toFixed(0)}K`}
    />
  );
}
