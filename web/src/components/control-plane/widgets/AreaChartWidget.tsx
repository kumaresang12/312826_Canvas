import React from 'react';

import AreaChart from '../shared/charts/AreaChart';
import type { WidgetComponentProps } from './WidgetWrapper';

export default function AreaChartWidget({ widget, metricData }: WidgetComponentProps) {
  if (!metricData || !metricData.series.length) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-text-secondary text-body-sm">No data available</p>
      </div>
    );
  }

  const { series } = metricData;

  const xData = series[0].data.map((d) => {
    const date = new Date(d.timestamp);
    // If span > 3 days show date, else show hour
    if (series[0].data.length > 48) {
      return `${date.getMonth() + 1}/${date.getDate()}`;
    }
    return date.getHours() + ':00';
  });

  const COLORS = ['#6366f1', '#14b8a6', '#f59e0b', '#22c55e'];

  return (
    <AreaChart
      xData={xData}
      series={series.map((s, idx) => {
        const hex = s.color ?? COLORS[idx % COLORS.length];
        return {
          name: s.name,
          data: s.data.map((d) => d.value),
          color: hex,
          areaColorTop: hex + '55',
          areaColorBottom: hex + '05',
        };
      })}
      thresholds={widget.displayConfig?.thresholds}
      chartStyle={{ height: '100%', width: '100%' }}
    />
  );
}
