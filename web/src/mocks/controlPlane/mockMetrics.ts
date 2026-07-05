import type { MetricQueryResponse } from '../../types/controlPlane';

// Generate a timestamp series starting from 24h ago
function makeTimestamps(count: number, intervalMs = 3600000): number[] {
  const now = Date.now();
  const start = now - (count - 1) * intervalMs;
  return Array.from({ length: count }, (_, i) => start + i * intervalMs);
}

const HOURS = makeTimestamps(24, 3600000);
const DAYS = makeTimestamps(30, 86400000);

function jitter(base: number, pct = 0.15): number {
  return base + (Math.random() - 0.5) * 2 * base * pct;
}

export const MOCK_METRICS: Record<string, MetricQueryResponse> = {
  llm_latency_p95: {
    metricName: 'llm_latency_p95',
    unit: 'ms',
    series: [
      {
        name: 'gpt-4o',
        data: HOURS.map((ts) => ({ timestamp: ts, value: Math.round(jitter(1800)) })),
        color: '#6366f1',
      },
      {
        name: 'claude-3-5-sonnet',
        data: HOURS.map((ts) => ({ timestamp: ts, value: Math.round(jitter(1400)) })),
        color: '#14b8a6',
      },
      {
        name: 'gemini-1.5-pro',
        data: HOURS.map((ts) => ({ timestamp: ts, value: Math.round(jitter(2100)) })),
        color: '#f59e0b',
      },
    ],
  },

  llm_requests_by_model: {
    metricName: 'llm_requests_by_model',
    unit: 'requests',
    series: [
      {
        name: 'Requests',
        data: [
          { timestamp: 1, value: 52400 },
          { timestamp: 2, value: 38900 },
          { timestamp: 3, value: 21000 },
          { timestamp: 4, value: 8300 },
          { timestamp: 5, value: 4253 },
        ],
        color: '#6366f1',
      },
    ],
  },

  token_usage_trend: {
    metricName: 'token_usage_trend',
    unit: 'tokens',
    series: [
      {
        name: 'Input Tokens',
        data: DAYS.map((ts) => ({ timestamp: ts, value: Math.round(jitter(900000)) })),
        color: '#6366f1',
      },
      {
        name: 'Output Tokens',
        data: DAYS.map((ts) => ({ timestamp: ts, value: Math.round(jitter(300000)) })),
        color: '#14b8a6',
      },
    ],
  },

  agent_run_duration_p95: {
    metricName: 'agent_run_duration_p95',
    unit: 's',
    series: [
      {
        name: 'p95 Duration',
        data: HOURS.map((ts) => ({ timestamp: ts, value: parseFloat(jitter(8.4).toFixed(1)) })),
        color: '#6366f1',
      },
      {
        name: 'p50 Duration',
        data: HOURS.map((ts) => ({ timestamp: ts, value: parseFloat(jitter(4.2).toFixed(1)) })),
        color: '#14b8a6',
      },
    ],
  },

  tool_calls_by_tool: {
    metricName: 'tool_calls_by_tool',
    unit: 'calls',
    series: [
      {
        name: 'Calls',
        data: [
          { timestamp: 1, value: 14823 },
          { timestamp: 2, value: 11200 },
          { timestamp: 3, value: 9400 },
          { timestamp: 4, value: 7832 },
          { timestamp: 5, value: 6100 },
          { timestamp: 6, value: 4200 },
          { timestamp: 7, value: 2950 },
        ],
        color: '#6366f1',
      },
    ],
  },

  agent_activity_heatmap: {
    metricName: 'agent_activity_heatmap',
    unit: 'runs',
    series: [
      {
        name: 'Agent Activity',
        data: Array.from({ length: 5 * 24 }, (_, i) => ({
          timestamp: i,
          value: Math.round(Math.random() * 80 + 10),
        })),
      },
    ],
  },

  daily_spend: {
    metricName: 'daily_spend',
    unit: '$',
    series: [
      {
        name: 'Daily Spend',
        data: DAYS.map((ts) => ({ timestamp: ts, value: parseFloat(jitter(94).toFixed(2)) })),
        color: '#6366f1',
      },
    ],
  },

  cost_by_model: {
    metricName: 'cost_by_model',
    unit: '$',
    series: [
      {
        name: 'Cost',
        data: [
          { timestamp: 1, value: 1284 },
          { timestamp: 2, value: 842 },
          { timestamp: 3, value: 421 },
          { timestamp: 4, value: 210 },
          { timestamp: 5, value: 90 },
        ],
        color: '#6366f1',
      },
    ],
  },

  agent_success_rate: {
    metricName: 'agent_success_rate',
    unit: '%',
    series: [
      {
        name: 'Success Rate',
        data: [{ timestamp: Date.now(), value: 94.7 }],
        color: '#22c55e',
      },
    ],
  },

  // ── Takeda metrics ────────────────────────────────────────────────────────

  tak_agents_by_task_volume: {
    metricName: 'tak_agents_by_task_volume',
    unit: 'tasks',
    series: [
      {
        name: 'Tasks',
        data: [
          { timestamp: 1, value: 1247 },
          { timestamp: 2, value: 847 },
          { timestamp: 3, value: 612 },
          { timestamp: 4, value: 384 },
          { timestamp: 5, value: 298 },
          { timestamp: 6, value: 267 },
          { timestamp: 7, value: 192 },
        ],
        color: '#6366f1',
      },
    ],
  },

  tak_token_burn_rate: {
    metricName: 'tak_token_burn_rate',
    unit: 'tokens',
    series: [
      {
        name: 'Token Burn',
        data: HOURS.map((ts) => ({ timestamp: ts, value: Math.round(jitter(85000)) })),
        color: '#6366f1',
      },
    ],
  },

  tak_security_events_timeline: {
    metricName: 'tak_security_events_timeline',
    unit: 'events',
    series: [
      {
        name: 'Security Events',
        data: HOURS.map((ts, i) => ({
          timestamp: ts,
          value: i === 9 ? 180 : Math.round(jitter(45)),
        })),
        color: '#ef4444',
      },
    ],
  },

  tak_incident_heatmap: {
    metricName: 'tak_incident_heatmap',
    unit: 'incidents',
    series: [
      {
        name: 'Incident Activity',
        data: Array.from({ length: 5 * 24 }, (_, i) => ({
          timestamp: i,
          value: Math.round(Math.random() * 15 + 1),
        })),
      },
    ],
  },
};
