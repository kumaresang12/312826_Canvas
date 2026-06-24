import React from 'react';

import BarChart from '../shared/charts/BarChart';
import type { WidgetComponentProps } from './WidgetWrapper';

const MODEL_LABELS: Record<number, string> = {
  1: 'GPT-4o',
  2: 'Claude 3.5',
  3: 'Gemini 1.5',
  4: 'GPT-3.5',
  5: 'Mistral',
};

const TOOL_LABELS: Record<number, string> = {
  1: 'web_search',
  2: 'code_exec',
  3: 'file_read',
  4: 'db_query',
  5: 'api_call',
  6: 'email_send',
  7: 'image_gen',
};

export default function BarChartWidget({ metricData }: WidgetComponentProps) {
  if (!metricData || !metricData.series.length) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-text-secondary text-body-sm">No data available</p>
      </div>
    );
  }

  const { series, metricName } = metricData;
  const primarySeries = series[0];

  const labelMap =
    metricName === 'llm_requests_by_model'
      ? MODEL_LABELS
      : metricName === 'tool_calls_by_tool'
        ? TOOL_LABELS
        : {};

  const xData = primarySeries.data.map((d) => labelMap[d.timestamp] ?? `Item ${d.timestamp}`);
  const values = primarySeries.data.map((d) => d.value);

  return (
    <BarChart
      xData={xData}
      series={[{
        name: primarySeries.name,
        data: values,
        color: primarySeries.color ?? 'var(--color-primary)',
      }]}
      chartStyle={{ height: '100%', width: '100%' }}
    />
  );
}
