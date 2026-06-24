import React from 'react';
import ReactECharts from 'echarts-for-react';
import { registerRaiTheme } from '../../echartsTheme';

registerRaiTheme();

export interface DonutChartDataItem {
  name: string;
  value: number;
  color?: string;
}

export interface DonutChartProps {
  data: DonutChartDataItem[];
  height?: number;
  innerRadius?: string;
  outerRadius?: string;
  showLegend?: boolean;
}

export default function DonutChart({
  data,
  height = 200,
  innerRadius = '55%',
  outerRadius = '80%',
  showLegend = true,
}: DonutChartProps) {
  const option = {
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'item',
      formatter: '{b}: {d}%',
    },
    legend: showLegend
      ? {
          orient: 'vertical',
          right: 0,
          top: 'middle',
          textStyle: { color: 'var(--color-text-muted)', fontSize: 11 },
        }
      : { show: false },
    series: [
      {
        type: 'pie',
        radius: [innerRadius, outerRadius],
        center: showLegend ? ['40%', '50%'] : ['50%', '50%'],
        data: data.map((d) => ({
          name: d.name,
          value: d.value,
          itemStyle: d.color ? { color: d.color } : undefined,
        })),
        label: { show: false },
        emphasis: {
          itemStyle: { shadowBlur: 8, shadowColor: 'rgba(0,0,0,0.2)' },
        },
      },
    ],
  };

  return (
    <ReactECharts
      option={option}
      theme="rai-dark"
      style={{ height, width: '100%' }}
      opts={{ renderer: 'svg' }}
    />
  );
}
