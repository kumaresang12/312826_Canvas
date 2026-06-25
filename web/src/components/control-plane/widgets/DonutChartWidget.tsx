import React from 'react';

import DonutChart from '../shared/charts/DonutChart';
import type { WidgetComponentProps } from './WidgetWrapper';

export default function DonutChartWidget({ tableData }: WidgetComponentProps) {
  if (!tableData.length) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-text-secondary text-body-sm">No data available</p>
      </div>
    );
  }

  const data = tableData.map((row) => ({
    name: String(row.name ?? ''),
    value: Number(row.value ?? 0),
    color: row.color ? String(row.color) : undefined,
  }));

  return (
    <div style={{ padding: '8px 0', height: '100%', display: 'flex', alignItems: 'center' }}>
      <DonutChart data={data} height={200} showLegend />
    </div>
  );
}
