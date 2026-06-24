import ReactECharts from 'echarts-for-react';
import React from 'react';

import type { WidgetComponentProps } from './WidgetWrapper';

export default function GaugeWidget({ scalarData, widget }: WidgetComponentProps) {
  const value = scalarData?.value ?? 0;
  const unit = scalarData?.unit ?? '%';

  const color =
    value >= 95
      ? '#22c55e'
      : value >= 85
        ? '#f59e0b'
        : '#ef4444';

  const option = {
    series: [
      {
        type: 'gauge',
        startAngle: 205,
        endAngle: -25,
        min: 0,
        max: 100,
        splitNumber: 5,
        radius: '85%',
        axisLine: {
          lineStyle: {
            width: 14,
            color: [
              [value / 100, color],
              [1, '#e2e8f0'],
            ],
          },
        },
        pointer: {
          icon: 'path://M12.8,0.7l12,40.1H0.7L12.8,0.7z',
          length: '12%',
          width: 8,
          offsetCenter: [0, '-55%'],
          itemStyle: { color },
        },
        axisTick: { show: false },
        splitLine: { show: false },
        axisLabel: { show: false },
        title: {
          offsetCenter: [0, '15%'],
          fontSize: 12,
          color: '#64748b',
        },
        detail: {
          offsetCenter: [0, '-20%'],
          valueAnimation: true,
          formatter: (v: number) => `${v.toFixed(1)}${unit}`,
          color,
          fontSize: 22,
          fontWeight: 700,
        },
        data: [
          {
            value,
            name: widget.title,
          },
        ],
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
