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
  // progress-bar: token budget consumed
  token_budget_usage: {
    value: 312,
    unit: '$',
    trend: 8.7,
    trendDirection: 'up',
    formatted: '$312',
  },
  // progress-bar: daily AI cost vs budget
  daily_cost_vs_budget: {
    value: 312,
    unit: '$',
    trend: 8.7,
    trendDirection: 'up',
    formatted: '$312',
  },
};

// Table data for data-table, donut-chart, stat-list, event-feed, comparison-bar widgets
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

  // donut-chart: task outcome breakdown
  agent_task_outcomes: [
    { name: 'Success',   value: 3358, color: '#22c55e' },
    { name: 'Partial',   value: 377,  color: '#f59e0b' },
    { name: 'Failed',    value: 112,  color: '#ef4444' },
    { name: 'Escalated', value: 354,  color: '#6366f1' },
  ],

  // donut-chart: token usage by model
  token_usage_by_model: [
    { name: 'Sonnet',  value: 62, color: '#6366f1' },
    { name: 'Haiku',   value: 31, color: '#22c55e' },
    { name: 'Opus',    value: 7,  color: '#f59e0b' },
  ],

  // stat-list: platform health status
  platform_health: [
    { label: 'API Gateway',            value: '142ms P95',  badge: 'Healthy',   badgeColor: 'var(--color-success)',  badgeBg: '#f0fdf4' },
    { label: 'Orchestration Engine',   value: 'Active',     badge: 'Healthy',   badgeColor: 'var(--color-success)',  badgeBg: '#f0fdf4' },
    { label: 'Model Endpoints',        value: '3 active',   badge: 'Healthy',   badgeColor: 'var(--color-success)',  badgeBg: '#f0fdf4' },
    { label: 'Vector DB',              value: '98.4% uptime', badge: 'Healthy', badgeColor: 'var(--color-success)',  badgeBg: '#f0fdf4' },
    { label: 'Message Queue',          value: '4ms lag',    badge: 'Watch',     badgeColor: 'var(--color-warning)',  badgeBg: '#fffbeb' },
    { label: 'Cache Hit Rate',         value: '87.2%',      badge: 'Good',      badgeColor: 'var(--color-success)',  badgeBg: '#f0fdf4' },
  ],

  // stat-list: adoption & economics
  adoption_economics: [
    { label: 'Active Users',           value: '287' },
    { label: 'Use Cases Deployed',     value: '7 of 10' },
    { label: 'MoM Automation Growth',  value: '+18%',    badge: '↑',  badgeColor: 'var(--color-success)', badgeBg: '#f0fdf4' },
    { label: 'AI Cost (MTD)',          value: '$6,840' },
    { label: 'Value Delivered (est.)', value: '$23,260', badge: '3.4×', badgeColor: 'var(--color-primary)', badgeBg: '#eef2ff' },
    { label: 'Net ROI',                value: '$16,420', badge: 'Est.', badgeColor: 'var(--color-text-muted)', badgeBg: 'var(--color-bg-muted)' },
  ],

  // progress-bar (multi): token budget by agent
  token_budget_by_agent: [
    { label: 'Incident Triage', value: 28, total: 100, unit: '%', color: '#6366f1' },
    { label: 'EUC Support',     value: 21, total: 100, unit: '%', color: '#22c55e' },
    { label: 'Patch & Comply',  value: 18, total: 100, unit: '%', color: '#f59e0b' },
    { label: 'SAP Change',      value: 14, total: 100, unit: '%', color: '#ef4444' },
    { label: 'Other',           value: 19, total: 100, unit: '%', color: 'var(--color-text-muted)' },
  ],

  // event-feed: security / AI threat events
  security_events: [
    { severity: 'critical', title: 'Prompt Injection Attempt',     message: 'Agent: Veeva/GxP — "ignore previous instructions" payload blocked', time: '2d ago' },
    { severity: 'critical', title: 'PII Detected in Prompt',       message: 'Agent: SAP Change — patient ID string blocked pre-submission',       time: '3d ago' },
    { severity: 'warning',  title: 'Model Abuse Pattern',          message: 'Agent: EUC Support — repeated anomalous prompt structure flagged',    time: '5d ago' },
    { severity: 'warning',  title: 'DLP Signal',                   message: 'Unusual data movement detected in EU region — rule 47',               time: '1d ago' },
    { severity: 'info',     title: 'Safety Filter Triggered',      message: '47 safety filter activations in last 7 days — within normal range',   time: '7d ago' },
  ],

  // event-feed: recent agent activity
  recent_agent_events: [
    { severity: 'positive', title: 'Agent Deployed',   message: 'ComplianceCheckAgent v2.1 promoted to production',  time: '12m ago' },
    { severity: 'warning',  title: 'HITL Escalation',  message: 'SAPChangeAgent escalated task #8821 for approval',  time: '34m ago' },
    { severity: 'critical', title: 'Agent Failed',     message: 'DataExtractorAgent failed on 3 consecutive runs',   time: '1h ago'  },
    { severity: 'info',     title: 'Policy Triggered', message: 'Token throttle applied to APAC region agents',      time: '2h ago'  },
    { severity: 'positive', title: 'SLA Met',          message: 'P1 incident INC0094201 resolved in 3h 47m',        time: '3h ago'  },
  ],

  // comparison-bar: MTTR before/after R.AI
  mttr_comparison: [
    { label: 'P1 · Critical', before: 502,  after: 227, unit: 'm', improvement: '▼ 55%' },
    { label: 'P2 · High',     before: 370,  after: 134, unit: 'm', improvement: '▼ 64%' },
    { label: 'P3 · Medium',   before: 195,  after: 47,  unit: 'm', improvement: '▼ 76%' },
    { label: 'P4 · Low',      before: 92,   after: 24,  unit: 'm', improvement: '▼ 74%' },
  ],

  // comparison-bar: cost per task trend (quarter over quarter)
  cost_per_task_trend: [
    { label: 'Q1',  before: 0.82, after: 0.82, unit: '$', improvement: 'baseline' },
    { label: 'Q2',  before: 0.82, after: 0.61, unit: '$', improvement: '▼ 26%' },
    { label: 'Q3',  before: 0.82, after: 0.44, unit: '$', improvement: '▼ 46%' },
    { label: 'Q4',  before: 0.82, after: 0.31, unit: '$', improvement: '▼ 62%' },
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
