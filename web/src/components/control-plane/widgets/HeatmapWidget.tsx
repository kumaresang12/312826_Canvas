import ReactECharts from 'echarts-for-react';
import React from 'react';

import type { WidgetComponentProps } from './WidgetWrapper';

const AGENT_NAMES = ['DataExtractor', 'ResearchAgent', 'CodeReview', 'Summary', 'Classifier'];
const HOURS = Array.from({ length: 24 }, (_, i) => `${i}:00`);

export default function HeatmapWidget({ metricData }: WidgetComponentProps) {
  if (!metricData) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-text-secondary text-body-sm">No data available</p>
      </div>
    );
  }

  // Build heatmap data: [hour, agentIdx, value]
  const heatData: [number, number, number][] = [];
  for (let agentIdx = 0; agentIdx < AGENT_NAMES.length; agentIdx++) {
    for (let hour = 0; hour < 24; hour++) {
      const dataIdx = agentIdx * 24 + hour;
      const point = metricData.series[0]?.data[dataIdx];
      heatData.push([hour, agentIdx, point?.value ?? Math.round(Math.random() * 80 + 5)]);
    }
  }

  const maxVal = Math.max(...heatData.map(([, , v]) => v));

  const option = {
    tooltip: {
      formatter: (p: { data: [number, number, number] }) =>
        `${AGENT_NAMES[p.data[1]]} @ ${HOURS[p.data[0]]}: ${p.data[2]} runs`,
    },
    grid: { top: 8, right: 16, bottom: 40, left: 16, containLabel: true },
    xAxis: {
      type: 'category',
      data: HOURS,
      axisLabel: { fontSize: 9, interval: 3 },
    },
    yAxis: {
      type: 'category',
      data: AGENT_NAMES,
      axisLabel: { fontSize: 10 },
    },
    visualMap: {
      show: false,
      min: 0,
      max: maxVal,
      inRange: { color: ['#e0e7ff', '#6366f1', '#312e81'] },
    },
    series: [
      {
        type: 'heatmap',
        data: heatData,
        itemStyle: { borderRadius: 2 },
        emphasis: {
          itemStyle: { shadowBlur: 10, shadowColor: 'rgba(99,102,241,0.4)' },
        },
      },
    ],
  };

  return (
    <ReactECharts
      option={option}
      theme="rai-dark"
      style={{ height: '100%', width: '100%' }}
      opts={{ renderer: 'canvas' }}
    />
  );
}
