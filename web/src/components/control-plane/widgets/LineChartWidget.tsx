import React from 'react';

import LineChart from '../shared/charts/LineChart';
import type { WidgetComponentProps } from './WidgetWrapper';

export default function LineChartWidget({ widget, metricData }: WidgetComponentProps) {
  if (!metricData || !metricData.series.length) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-text-secondary text-body-sm">No data available</p>
      </div>
    );
  }

  const { series } = metricData;

  // Build xAxis from first series timestamps
  const xData = series[0].data.map((d) => {
    const date = new Date(d.timestamp);
    return date.getHours() + ':00';
  });

  return (
    <LineChart
      xData={xData}
      series={series.map((s) => ({
        name: s.name,
        data: s.data.map((d) => d.value),
        color: s.color,
      }))}
      thresholds={widget.displayConfig?.thresholds}
      chartStyle={{ height: '100%', width: '100%' }}
    />
  );
}
