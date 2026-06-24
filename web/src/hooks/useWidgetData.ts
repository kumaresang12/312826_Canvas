import { useEffect, useState } from 'react';

import { MOCK_ALERTS } from '../mocks/controlPlane/mockAlerts';
import { MOCK_METRICS } from '../mocks/controlPlane/mockMetrics';
import { MOCK_SLOS } from '../mocks/controlPlane/mockSlos';
import type { Alert, MetricQueryResponse, ScalarValue, Slo } from '../types/controlPlane';
import type { WidgetQueryConfig } from '../types/controlPlane';

// Scalar values for metric-card widgets
const MOCK_SCALARS: Record<string, ScalarValue> = {
  total_llm_requests: {
    value: 124853,
    unit: '',
    trend: 12.4,
    trendDirection: 'up',
    formatted: '124,853',
  },
  avg_latency_p95: {
    value: 1842,
    unit: 'ms',
    trend: -3.2,
    trendDirection: 'down',
    formatted: '1,842ms',
  },
  total_tokens: {
    value: 48200000,
    unit: '',
    trend: 8.7,
    trendDirection: 'up',
    formatted: '48.2M',
  },
  total_cost: {
    value: 2847,
    unit: '$',
    trend: 15.1,
    trendDirection: 'up',
    formatted: '$2,847',
  },
  mtd_cost: {
    value: 2847,
    unit: '$',
    trend: 15.1,
    trendDirection: 'up',
    formatted: '$2,847',
  },
  projected_month_end: {
    value: 4210,
    unit: '$',
    trend: 5.3,
    trendDirection: 'up',
    formatted: '$4,210',
  },
  cost_per_1k_tokens: {
    value: 0.023,
    unit: '$',
    trend: -1.8,
    trendDirection: 'down',
    formatted: '$0.023',
  },
  agent_runs_24h: {
    value: 3847,
    unit: '',
    trend: 22.1,
    trendDirection: 'up',
    formatted: '3,847',
  },
  hitl_pending: {
    value: 12,
    unit: '',
    trend: 100,
    trendDirection: 'up',
    formatted: '12',
  },
  avg_run_duration: {
    value: 8.4,
    unit: 's',
    trend: -5.6,
    trendDirection: 'down',
    formatted: '8.4s',
  },
  agent_success_rate: {
    value: 94.7,
    unit: '%',
    trend: 0.3,
    trendDirection: 'up',
    formatted: '94.7%',
  },
};

// Table data for data-table widgets
const MOCK_TABLE_DATA: Record<string, Record<string, unknown>[]> = {
  top_agents_by_cost: [
    { agent: 'DataExtractorAgent', runs: 1284, tokens: '12.4M', cost: '$842', avg_cost: '$0.66' },
    { agent: 'ResearchAgent', runs: 923, tokens: '9.1M', cost: '$621', avg_cost: '$0.67' },
    { agent: 'CodeReviewAgent', runs: 2103, tokens: '6.8M', cost: '$421', avg_cost: '$0.20' },
    { agent: 'SummaryAgent', runs: 4200, tokens: '4.2M', cost: '$298', avg_cost: '$0.07' },
    { agent: 'ClassificationAgent', runs: 8932, tokens: '3.1M', cost: '$210', avg_cost: '$0.02' },
    { agent: 'TranslationAgent', runs: 3211, tokens: '2.9M', cost: '$190', avg_cost: '$0.06' },
    { agent: 'QAAgent', runs: 1102, tokens: '1.8M', cost: '$142', avg_cost: '$0.13' },
    { agent: 'MonitoringAgent', runs: 14820, tokens: '0.9M', cost: '$63', avg_cost: '$0.004' },
  ],
};

export interface WidgetDataResult {
  metricData: MetricQueryResponse | null;
  scalarData: ScalarValue | null;
  alerts: Alert[];
  slos: Slo[];
  tableData: Record<string, unknown>[];
  isLoading: boolean;
  error: string | null;
}

export function useWidgetData(
  _widgetId: string,
  queryConfig: WidgetQueryConfig
): WidgetDataResult {
  const [isLoading, setIsLoading] = useState(true);
  const [error] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    const timer = setTimeout(() => {
      if (!cancelled) setIsLoading(false);
    }, 500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [queryConfig.metricName]);

  const metricName = queryConfig.metricName;

  return {
    metricData: MOCK_METRICS[metricName] ?? null,
    scalarData: MOCK_SCALARS[metricName] ?? null,
    alerts: metricName === 'active_alerts' ? MOCK_ALERTS : [],
    slos: metricName === 'slos' ? MOCK_SLOS : [],
    tableData: MOCK_TABLE_DATA[metricName] ?? [],
    isLoading,
    error,
  };
}
