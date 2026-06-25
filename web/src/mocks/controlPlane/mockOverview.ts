// ─── KPI Cards ───────────────────────────────────────────────────────────────

export interface OverviewKpi {
  id: string;
  label: string;
  value: string;
  rawValue: number;
  delta: string;
  deltaDirection: 'up' | 'down';
  deltaPositive: boolean; // up is good for some metrics, bad for others
  sparkline: number[];
  unit?: string;
}

export const MOCK_OVERVIEW_KPIS: OverviewKpi[] = [
  {
    id: 'total_requests',
    label: 'Total Requests',
    value: '1.24M',
    rawValue: 1240000,
    delta: '18.6%',
    deltaDirection: 'up',
    deltaPositive: true,
    sparkline: [820000, 870000, 910000, 880000, 950000, 1010000, 980000, 1050000, 1110000, 1180000, 1200000, 1240000],
  },
  {
    id: 'success_rate',
    label: 'Success Rate',
    value: '96.28%',
    rawValue: 96.28,
    delta: '2.45%',
    deltaDirection: 'up',
    deltaPositive: true,
    sparkline: [93.1, 93.8, 94.2, 93.9, 94.7, 95.1, 94.9, 95.4, 95.8, 96.0, 96.1, 96.28],
  },
  {
    id: 'avg_latency',
    label: 'Avg Latency (p50)',
    value: '2.34s',
    rawValue: 2.34,
    delta: '0.45s',
    deltaDirection: 'up',
    deltaPositive: false, // higher latency is bad
    sparkline: [1.8, 1.9, 2.0, 1.95, 2.1, 2.2, 2.15, 2.25, 2.3, 2.28, 2.32, 2.34],
  },
  {
    id: 'error_rate',
    label: 'Error Rate',
    value: '3.72%',
    rawValue: 3.72,
    delta: '1.22%',
    deltaDirection: 'up',
    deltaPositive: false, // higher error rate is bad
    sparkline: [2.1, 2.3, 2.2, 2.5, 2.8, 2.9, 3.1, 3.3, 3.5, 3.6, 3.68, 3.72],
  },
  {
    id: 'total_cost',
    label: 'Total Cost',
    value: '$4,523',
    rawValue: 4523,
    delta: '12.8%',
    deltaDirection: 'up',
    deltaPositive: false,
    sparkline: [2800, 2950, 3100, 3050, 3300, 3500, 3600, 3750, 3900, 4100, 4350, 4523],
  },
  {
    id: 'total_tokens',
    label: 'Total Tokens',
    value: '450.2M',
    rawValue: 450200000,
    delta: '15.6%',
    deltaDirection: 'up',
    deltaPositive: true,
    sparkline: [280000000, 295000000, 310000000, 305000000, 330000000, 350000000, 365000000, 385000000, 400000000, 420000000, 438000000, 450200000],
  },
];

// ─── Requests Over Time ───────────────────────────────────────────────────────

export interface TimeSeriesPoint {
  label: string;
  value: number;
}

// Values are randomized at module load — stable within a session, vary across refreshes.
function generateHourlyData(base: number, variance: number, hours = 24): TimeSeriesPoint[] {
  const now = new Date();
  return Array.from({ length: hours }, (_, i) => {
    const t = new Date(now.getTime() - (hours - 1 - i) * 3600000);
    const hour = t.getHours();
    const label = hour === 0 ? '12 AM' : hour < 12 ? `${hour} AM` : hour === 12 ? '12 PM' : `${hour - 12} PM`;
    const noise = (Math.random() - 0.5) * variance;
    const peak = hour >= 9 && hour <= 18 ? 1.4 : 0.7; // business hours peak
    return { label, value: Math.round(Math.max(0, base * peak + noise)) };
  });
}

export const MOCK_REQUESTS_OVER_TIME = generateHourlyData(42000, 8000);

// ─── Top Agents ───────────────────────────────────────────────────────────────

export interface TopAgentEntry {
  name: string;
  requests: number;
  delta: string;
  deltaPositive: boolean;
  color: string;
}

export const MOCK_TOP_AGENTS: TopAgentEntry[] = [
  { name: 'Support Agent',     requests: 412000, delta: '+18%', deltaPositive: true,  color: '#6366f1' },
  { name: 'Research Agent',    requests: 298000, delta: '+12%', deltaPositive: true,  color: '#14b8a6' },
  { name: 'Sales Agent',       requests: 214000, delta: '+20%', deltaPositive: true,  color: '#8b5cf6' },
  { name: 'Content Generator', requests: 174000, delta: '+8%',  deltaPositive: true,  color: '#f59e0b' },
  { name: 'Data Analyst',      requests: 126000, delta: '+15%', deltaPositive: true,  color: '#22c55e' },
];

// ─── Status Summary ───────────────────────────────────────────────────────────

export interface StatusSummary {
  healthy: number;
  warning: number;
  error: number;
}

export const MOCK_STATUS_SUMMARY: StatusSummary = {
  healthy: 26,
  warning: 4,
  error: 2,
};

// ─── Key Insights ─────────────────────────────────────────────────────────────

export type InsightSeverity = 'critical' | 'warning' | 'info' | 'positive';

export interface KeyInsight {
  id: string;
  severity: InsightSeverity;
  title: string;
  body: string;
  ctaLabel: string;
  ctaSection: string;
}

export const MOCK_KEY_INSIGHTS: KeyInsight[] = [
  {
    id: 'latency_spike',
    severity: 'warning',
    title: 'Latency Spike',
    body: 'P95 latency increased by 22% compared to yesterday. Support Agent is the primary driver.',
    ctaLabel: 'View latency',
    ctaSection: 'obs-latency',
  },
  {
    id: 'top_error',
    severity: 'critical',
    title: 'Top Error',
    body: 'External API timeout errors increased by 35%. 512 occurrences across 3 agents.',
    ctaLabel: 'View errors',
    ctaSection: 'obs-errors',
  },
  {
    id: 'cost_increase',
    severity: 'warning',
    title: 'Cost Increase',
    body: 'Total cost is up by 12.8% due to higher usage and retries from Support Agent.',
    ctaLabel: 'View cost',
    ctaSection: 'cost',
  },
  {
    id: 'high_token_usage',
    severity: 'info',
    title: 'High Token Usage',
    body: 'Token usage increased by 15.6%. Sales Agent accounts for 20% of total tokens today.',
    ctaLabel: 'View usage',
    ctaSection: 'cost-and-usage',
  },
];

// ─── Recent Errors ────────────────────────────────────────────────────────────

export interface RecentError {
  id: string;
  message: string;
  occurrences: number;
  firstSeen: string;
  affectedAgent: string;
  severity: 'critical' | 'warning';
}

export const MOCK_RECENT_ERRORS: RecentError[] = [
  { id: 'e1', message: 'External API timeout',    occurrences: 512, firstSeen: '10:24 AM', affectedAgent: 'Support Agent',     severity: 'critical' },
  { id: 'e2', message: 'Rate limit exceeded',     occurrences: 268, firstSeen: '10:20 AM', affectedAgent: 'Research Agent',    severity: 'critical' },
  { id: 'e3', message: 'Invalid JSON response',   occurrences: 153, firstSeen: '09:45 AM', affectedAgent: 'Content Generator', severity: 'warning'  },
  { id: 'e4', message: 'Knowledge base not found',occurrences: 97,  firstSeen: '09:12 AM', affectedAgent: 'Support Agent',     severity: 'warning'  },
  { id: 'e5', message: 'Prompt length exceeded',  occurrences: 64,  firstSeen: '08:55 AM', affectedAgent: 'Sales Agent',       severity: 'warning'  },
];

// ─── Latency Distribution ─────────────────────────────────────────────────────

export interface LatencyBucket {
  bucket: string;
  count: number;
}

export const MOCK_LATENCY_DISTRIBUTION: LatencyBucket[] = [
  { bucket: '0-1s',   count: 28400 },
  { bucket: '1-2s',   count: 21300 },
  { bucket: '2-5s',   count: 15600 },
  { bucket: '5-10s',  count: 8200  },
  { bucket: '10-20s', count: 3100  },
  { bucket: '20s+',   count: 890   },
];

// ─── Top Slow Traces ──────────────────────────────────────────────────────────

export interface SlowTrace {
  traceId: string;
  latency: string;
  agent: string;
}

export const MOCK_SLOW_TRACES: SlowTrace[] = [
  { traceId: 'trace_8f3d2a1b', latency: '12.34s', agent: 'Support Agent'     },
  { traceId: 'trace_c7a1b3d9', latency: '8.76s',  agent: 'Research Agent'    },
  { traceId: 'trace_5e9d2f1c', latency: '7.21s',  agent: 'Sales Agent'       },
  { traceId: 'trace_a1b2c3d4', latency: '6.42s',  agent: 'Content Generator' },
  { traceId: 'trace_9f8e7d6c', latency: '5.98s',  agent: 'Data Analyst'      },
];
