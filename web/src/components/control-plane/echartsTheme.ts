import * as echarts from 'echarts/core';

const RAI_THEME = {
  color: ['#6366f1', '#14b8a6', '#f59e0b', '#22c55e', '#f97316', '#ef4444', '#8b5cf6', '#06b6d4'],
  backgroundColor: 'transparent',
  textStyle: {
    color: '#64748b',
    fontFamily: 'system-ui, -apple-system, sans-serif',
  },
  title: {
    textStyle: { color: '#1e293b' },
    subtextStyle: { color: '#64748b' },
  },
  line: {
    smooth: true,
    symbol: 'circle',
    symbolSize: 4,
    itemStyle: { borderWidth: 2 },
  },
  bar: {
    itemStyle: { barBorderRadius: [4, 4, 0, 0] },
  },
  categoryAxis: {
    axisLine: { show: true, lineStyle: { color: '#e2e8f0' } },
    axisTick: { show: false },
    axisLabel: { color: '#64748b', fontSize: 11 },
    splitLine: { show: false },
  },
  valueAxis: {
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: { color: '#64748b', fontSize: 11 },
    splitLine: { lineStyle: { color: '#e2e8f0', type: 'dashed' } },
  },
  tooltip: {
    backgroundColor: '#1e293b',
    borderColor: '#334155',
    borderWidth: 1,
    textStyle: { color: '#f8fafc', fontSize: 12 },
    axisPointer: {
      lineStyle: { color: '#475569' },
      crossStyle: { color: '#475569' },
    },
  },
  legend: {
    textStyle: { color: '#64748b', fontSize: 12 },
    pageTextStyle: { color: '#64748b' },
  },
  grid: {
    top: 40,
    right: 16,
    bottom: 40,
    left: 16,
    containLabel: true,
  },
};

let registered = false;

export function registerRaiTheme(): void {
  if (registered) return;
  echarts.registerTheme('rai-dark', RAI_THEME);
  registered = true;
}
