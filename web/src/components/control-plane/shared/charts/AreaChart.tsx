import React from 'react';
import ReactECharts from 'echarts-for-react';
import { registerRaiTheme } from '../../echartsTheme';

registerRaiTheme();

export interface AreaChartSeries {
  name: string;
  data: number[];
  color?: string;
  areaOpacity?: number;
  /** Optional explicit rgba/hex color for gradient top stop (needed when color is a CSS var) */
  areaColorTop?: string;
  /** Optional explicit rgba/hex color for gradient bottom stop */
  areaColorBottom?: string;
}

export interface AreaChartProps {
  xData: string[];
  series: AreaChartSeries[];
  height?: number;
  /** Override the style object on the chart root, e.g. { height: '100%' } */
  chartStyle?: React.CSSProperties;
  yAxisFormatter?: (v: number) => string;
  smooth?: boolean;
}

export default function AreaChart({
  xData,
  series,
  height = 200,
  chartStyle,
  yAxisFormatter,
  smooth = true,
}: AreaChartProps) {
  const option = {
    backgroundColor: 'transparent',
    grid: { left: 40, right: 16, top: 16, bottom: 24, containLabel: true },
    tooltip: { trigger: 'axis' },
    legend: series.length > 1 ? { bottom: 0 } : { show: false },
    xAxis: {
      type: 'category',
      data: xData,
      boundaryGap: false,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: 'var(--color-text-muted)', fontSize: 10 },
      splitLine: { show: false },
    },
    yAxis: {
      type: 'value',
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        color: 'var(--color-text-muted)',
        fontSize: 10,
        formatter: yAxisFormatter,
      },
      splitLine: { lineStyle: { color: 'var(--color-border-muted)', type: 'dashed' } },
    },
    series: series.map((s) => {
      const opacity = s.areaOpacity ?? 0.15;
      const color = s.color ?? 'var(--color-primary)';
      const areaStyle = (s.areaColorTop || s.areaColorBottom)
        ? {
            color: {
              type: 'linear',
              x: 0, y: 0, x2: 0, y2: 1,
              colorStops: [
                { offset: 0, color: s.areaColorTop ?? color },
                { offset: 1, color: s.areaColorBottom ?? 'rgba(0,0,0,0)' },
              ],
            },
          }
        : { opacity };
      return {
        name: s.name,
        type: 'line',
        smooth,
        symbol: 'none',
        data: s.data,
        lineStyle: { color, width: 2 },
        itemStyle: { color },
        areaStyle,
      };
    }),
  };

  return (
    <ReactECharts
      option={option}
      theme="rai-dark"
      style={chartStyle ?? { height, width: '100%' }}
      opts={{ renderer: 'svg' }}
    />
  );
}
