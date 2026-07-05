import React from 'react';
import ReactECharts from 'echarts-for-react';
import { registerRaiTheme } from '../../echartsTheme';

registerRaiTheme();

export interface LineChartSeries {
  name: string;
  data: number[];
  color?: string;
}

export interface ChartThreshold {
  value: number;
  label?: string;
  color?: string;
}

export interface LineChartProps {
  xData: string[];
  series: LineChartSeries[];
  height?: number;
  chartStyle?: React.CSSProperties;
  yAxisFormatter?: (v: number) => string;
  smooth?: boolean;
  showLegend?: boolean;
  /** Horizontal reference lines — e.g. SLA target, budget limit */
  thresholds?: ChartThreshold[];
}

export default function LineChart({
  xData,
  series,
  height = 200,
  chartStyle,
  yAxisFormatter,
  smooth = true,
  showLegend,
  thresholds,
}: LineChartProps) {
  const legendVisible = showLegend ?? series.length > 1;

  const option = {
    backgroundColor: 'transparent',
    grid: { left: 40, right: 16, top: legendVisible ? 36 : 16, bottom: 24, containLabel: true },
    tooltip: { trigger: 'axis' },
    legend: legendVisible
      ? {
          top: 0,
          right: 0,
          textStyle: { color: 'var(--color-text-muted)', fontSize: 11 },
        }
      : { show: false },
    xAxis: {
      type: 'category',
      data: xData,
      boundaryGap: false,
      axisLine: { lineStyle: { color: 'var(--color-border-default)' } },
      axisTick: { show: false },
      axisLabel: { color: 'var(--color-text-muted)', fontSize: 10, interval: 3 },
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
    series: series.map((s, idx) => ({
      name: s.name,
      type: 'line',
      smooth,
      symbol: 'none',
      data: s.data,
      lineStyle: s.color ? { color: s.color, width: 2 } : { width: 2 },
      itemStyle: s.color ? { color: s.color } : undefined,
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
    })),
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
