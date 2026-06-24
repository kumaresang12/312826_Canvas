export interface LatencyDataPoint {
  hour: string;
  p50: number;
  p95: number;
  p99: number;
}

export interface AgentLatency {
  agent: string;
  p95Ms: number;
}

export const LATENCY_OVER_TIME: LatencyDataPoint[] = [
  { hour: '12 AM', p50: 2.1, p95: 5.8, p99: 11.2 },
  { hour: '1 AM',  p50: 1.9, p95: 5.2, p99: 10.4 },
  { hour: '2 AM',  p50: 1.8, p95: 4.9, p99: 9.8 },
  { hour: '3 AM',  p50: 1.7, p95: 4.6, p99: 9.1 },
  { hour: '4 AM',  p50: 1.8, p95: 5.1, p99: 10.2 },
  { hour: '5 AM',  p50: 2.0, p95: 5.4, p99: 10.8 },
  { hour: '6 AM',  p50: 2.2, p95: 5.9, p99: 11.8 },
  { hour: '7 AM',  p50: 2.5, p95: 6.4, p99: 12.9 },
  { hour: '8 AM',  p50: 2.8, p95: 7.1, p99: 14.2 },
  { hour: '9 AM',  p50: 3.1, p95: 7.8, p99: 15.6 },
  { hour: '10 AM', p50: 3.4, p95: 8.2, p99: 16.4 },
  { hour: '11 AM', p50: 3.2, p95: 7.9, p99: 15.8 },
  { hour: '12 PM', p50: 3.5, p95: 8.6, p99: 17.2 },
  { hour: '1 PM',  p50: 3.3, p95: 8.1, p99: 16.2 },
  { hour: '2 PM',  p50: 3.1, p95: 7.6, p99: 15.2 },
  { hour: '3 PM',  p50: 2.9, p95: 7.2, p99: 14.4 },
  { hour: '4 PM',  p50: 3.0, p95: 7.4, p99: 14.8 },
  { hour: '5 PM',  p50: 2.8, p95: 7.0, p99: 14.0 },
  { hour: '6 PM',  p50: 2.6, p95: 6.5, p99: 13.0 },
  { hour: '7 PM',  p50: 2.4, p95: 6.1, p99: 12.2 },
  { hour: '8 PM',  p50: 2.2, p95: 5.7, p99: 11.4 },
  { hour: '9 PM',  p50: 2.1, p95: 5.5, p99: 11.0 },
  { hour: '10 PM', p50: 2.0, p95: 5.3, p99: 10.6 },
  { hour: '11 PM', p50: 1.9, p95: 5.0, p99: 10.0 },
];

export const LATENCY_DISTRIBUTION: { bucket: string; count: number }[] = [
  { bucket: '0-1s',  count: 8420 },
  { bucket: '1-2s',  count: 22840 },
  { bucket: '2-3s',  count: 31680 },
  { bucket: '3-5s',  count: 18940 },
  { bucket: '5-10s', count: 7320 },
  { bucket: '10-20s', count: 2180 },
  { bucket: '20s+',  count: 342 },
];

export const LATENCY_BY_AGENT: AgentLatency[] = [
  { agent: 'Research Agent',   p95Ms: 18240 },
  { agent: 'Data Analyst',     p95Ms: 12840 },
  { agent: 'Content Generator', p95Ms: 9620 },
  { agent: 'Sales Copilot',    p95Ms: 6210 },
  { agent: 'Support Agent',    p95Ms: 4380 },
];
