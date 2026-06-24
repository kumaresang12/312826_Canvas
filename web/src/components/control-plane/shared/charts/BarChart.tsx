import React from 'react';
import ReactECharts from 'echarts-for-react';
import { registerRaiTheme } from '../../echartsTheme';

registerRaiTheme();

export interface BarChartSeries {
  name: string;
  data: number[];
  color?: string;
}

export interface BarChartProps {
  xData: string[];
  series: BarChartSeries[];
  height?: number;
  chartStyle?: React.CSSProperties;
  yAxisFormatter?: (v: number) => string;
  horizontal?: boolean;
  showLegend?: boolean;
}

export default function BarChart({
  xData,
  series,
  height = 200,
  chartStyle,
  yAxisFormatter,
  horizontal = false,
  showLegend,
}: BarChartProps) {
  const legendVisible = showLegend ?? series.length > 1;

  const categoryAxis = {
    type: 'category',
    data: xData,
    axisLabel: { color: 'var(--color-text-muted)', fontSize: 10, rotate: horizontal ? 0 : (xData.length > 6 ? 30 : 0) },
    axisLine: { lineStyle: { color: 'var(--color-border-default)' } },
    axisTick: { show: false },
  };

  const valueAxis = {
    type: 'value',
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: {
      color: 'var(--color-text-muted)',
      fontSize: 10,
      formatter: yAxisFormatter,
    },
    splitLine: { lineStyle: { color: 'var(--color-border-muted)', type: 'dashed' } },
  };

  const option = {
    backgroundColor: 'transparent',
    grid: { left: 40, right: 16, top: legendVisible ? 36 : 16, bottom: 24, containLabel: true },
    tooltip: { trigger: 'axis' },
    legend: legendVisible ? { bottom: 0 } : { show: false },
    xAxis: horizontal ? valueAxis : categoryAxis,
    yAxis: horizontal ? categoryAxis : valueAxis,
    series: series.map((s) => ({
      name: s.name,
      type: 'bar',
      data: s.data,
      itemStyle: {
        color: s.color ?? 'var(--color-primary)',
        borderRadius: horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0],
      },
      barMaxWidth: 48,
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
