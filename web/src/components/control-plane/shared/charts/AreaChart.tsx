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

export interface ChartThreshold {
  value: number;
  label?: string;
  color?: string;
}

export interface AreaChartProps {
  xData: string[];
  series: AreaChartSeries[];
  height?: number;
  /** Override the style object on the chart root, e.g. { height: '100%' } */
  chartStyle?: React.CSSProperties;
  yAxisFormatter?: (v: number) => string;
  smooth?: boolean;
  /** Horizontal reference lines — e.g. SLA target, budget limit */
  thresholds?: ChartThreshold[];
}

export default function AreaChart({
  xData,
  series,
  height = 200,
  chartStyle,
  yAxisFormatter,
  smooth = true,
  thresholds,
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
    series: series.map((s, idx) => {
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
        // Attach threshold markLines to the first series only
        ...(idx === 0 && thresholds?.length
          ? {
              markLine: {
                silent: true,
                symbol: ['none', 'none'],
                data: thresholds.map((t) => ({
                  yAxis: t.value,
                  name: t.label ?? String(t.value),
                  lineStyle: { color: t.color ?? '#f59e0b', type: 'dashed', width: 1.5 },
                  label: {
                    show: true,
                    position: 'insideEndTop',
                    fontSize: 10,
                    color: t.color ?? '#f59e0b',
                    formatter: (p: { name: string; value: number }) =>
                      p.name !== String(p.value) ? `${p.name} (${p.value})` : String(p.value),
                  },
                })),
              },
            }
          : {}),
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
