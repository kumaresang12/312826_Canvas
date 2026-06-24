export type AgentStatus = 'healthy' | 'warning' | 'unhealthy' | 'idle';

export interface AgentExecution {
  id: string;
  startedAt: string;
  durationMs: number;
  status: 'success' | 'failed' | 'running' | 'timeout';
  model: string;
  promptTokens: number;
  completionTokens: number;
  cost: number;
  toolCalls: number;
  failureReason?: string;
}

export interface AgentToolCall {
  tool: string;
  count: number;
  avgDurationMs: number;
  errorRate: number;
}

export interface AgentModelUsage {
  model: string;
  requests: number;
  tokens: number;
  cost: number;
  pct: number;
}

export interface ActivityTimelineItem {
  time: string;
  action: string;
  status: 'success' | 'warning' | 'error' | 'slow';
  duration: string;
}

export interface ToolUsageItem {
  tool: string;
  count: number;
  pct: number;
}

export interface RecentFailureItem {
  title: string;
  description: string;
  time: string;
  severity: 'critical' | 'high' | 'medium';
}

export interface AgentDetails {
  agentId: string;
  type: string;
  model: string;
  created: string;
  environment: string;
  owner: string;
  lastUpdated: string;
}

export interface Agent {
  id: string;
  name: string;
  description: string;
  status: AgentStatus;
  tags: string[];
  // KPIs
  successRate: number;       // 0-100
  latencyP95Ms: number;
  totalCostMtd: number;
  errorRate: number;         // 0-100
  runsLast24h: number;
  activeRuns: number;
  // Trend vs last period
  successRateDelta: number;
  latencyDelta: number;
  costDelta: number;
  errorRateDelta: number;
  // Details
  executions: AgentExecution[];
  toolCalls: AgentToolCall[];
  modelUsage: AgentModelUsage[];
  topFailureReasons: { reason: string; count: number }[];
  // New fields for enhanced UI
  type: string;
  environment: string;
  owner: string;
  model: string;
  agentId: string;
  createdAt: string;
  lastUpdatedAt: string;
  latencyP50Ms: number;
  totalCost24h: number;
  totalTokens24h: number;
  totalRequests24h: number;
  trendSparkline: number[];
  activityTimeline: ActivityTimelineItem[];
  requestVolume: number[];
  toolUsage: ToolUsageItem[];
  recentFailures: RecentFailureItem[];
  agentDetails: AgentDetails;
}

// ─── Mock executions helper ───────────────────────────────────────────────────

function makeExec(
  id: string,
  hoursAgo: number,
  status: AgentExecution['status'],
  model: string,
  durationMs: number,
  cost: number,
  toolCalls: number,
  failureReason?: string
): AgentExecution {
  const d = new Date(Date.now() - hoursAgo * 3600000);
  const prompt = Math.round(durationMs * 1.8);
  const completion = Math.round(durationMs * 0.7);
  return {
    id,
    startedAt: d.toISOString(),
    durationMs,
    status,
    model,
    promptTokens: prompt,
    completionTokens: completion,
    cost,
    toolCalls,
    failureReason,
  };
}

// ─── Agents ───────────────────────────────────────────────────────────────────

export const MOCK_AGENTS: Agent[] = [
  {
    id: 'agent-support',
    name: 'Support Agent',
    description: 'Handles customer support tickets — classifies, routes, and drafts responses using GPT-4o.',
    status: 'healthy',
    tags: ['production', 'customer-facing', 'gpt-4o'],
    successRate: 97.8,
    latencyP95Ms: 2140,
    totalCostMtd: 842,
    errorRate: 2.2,
    runsLast24h: 1284,
    activeRuns: 3,
    successRateDelta: 0.4,
    latencyDelta: -3.1,
    costDelta: 18.2,
    errorRateDelta: -0.4,
    executions: [
      makeExec('e1', 0.2,  'success', 'gpt-4o', 1840, 0.022, 3),
      makeExec('e2', 0.5,  'success', 'gpt-4o', 2100, 0.026, 4),
      makeExec('e3', 1.1,  'failed',  'gpt-4o', 980,  0.012, 1, 'External API timeout'),
      makeExec('e4', 1.4,  'success', 'gpt-4o', 1960, 0.024, 3),
      makeExec('e5', 2.0,  'success', 'gpt-4o', 2240, 0.028, 5),
      makeExec('e6', 2.8,  'timeout', 'gpt-4o', 30000, 0.041, 2, 'Execution timeout exceeded 30s'),
      makeExec('e7', 3.5,  'success', 'gpt-4o', 1780, 0.021, 3),
      makeExec('e8', 4.2,  'success', 'claude-3-5-sonnet', 1620, 0.018, 2),
      makeExec('e9', 5.0,  'success', 'gpt-4o', 2050, 0.025, 4),
      makeExec('e10', 6.1, 'failed',  'gpt-4o', 740,  0.009, 1, 'Rate limit exceeded'),
    ],
    toolCalls: [
      { tool: 'search_kb',       count: 3841, avgDurationMs: 210, errorRate: 0.8 },
      { tool: 'create_ticket',   count: 2104, avgDurationMs: 340, errorRate: 1.2 },
      { tool: 'get_customer',    count: 1284, avgDurationMs: 95,  errorRate: 0.2 },
      { tool: 'send_email',      count: 892,  avgDurationMs: 480, errorRate: 3.1 },
      { tool: 'classify_intent', count: 1284, avgDurationMs: 45,  errorRate: 0.1 },
    ],
    modelUsage: [
      { model: 'gpt-4o',             requests: 1041, tokens: 9200000, cost: 712, pct: 84.6 },
      { model: 'claude-3-5-sonnet',  requests: 189,  tokens: 1400000, cost: 98,  pct: 11.6 },
      { model: 'gpt-3.5-turbo',      requests: 54,   tokens: 380000,   cost: 32,  pct: 3.8 },
    ],
    topFailureReasons: [
      { reason: 'External API timeout',      count: 18 },
      { reason: 'Rate limit exceeded',       count: 12 },
      { reason: 'Context window exceeded',   count: 5 },
      { reason: 'Invalid tool response',     count: 1 },
    ],
    type: 'Support',
    environment: 'Production',
    owner: 'CX Team',
    model: 'GPT-4o',
    agentId: 'agent_001',
    createdAt: 'Jan 12, 2025',
    lastUpdatedAt: '2 minutes ago',
    latencyP50Ms: 2120,
    totalCost24h: 12450,
    totalTokens24h: 120400000,
    totalRequests24h: 8421,
    trendSparkline: [65, 72, 68, 80, 75, 82, 78, 85, 90, 88, 92, 97],
    activityTimeline: [
      { time: '10:30 AM', action: 'Customer support ticket processed', status: 'success', duration: '12.4s' },
      { time: '10:28 AM', action: 'Knowledge base search', status: 'success', duration: '2.1s' },
      { time: '10:25 AM', action: 'Email response drafted', status: 'success', duration: '8.7s' },
      { time: '10:22 AM', action: 'Ticket classification failed', status: 'error', duration: '1.2s' },
      { time: '10:18 AM', action: 'CRM customer lookup', status: 'slow', duration: '18.3s' },
      { time: '10:15 AM', action: 'Support ticket routed', status: 'success', duration: '3.4s' },
    ],
    requestVolume: [120, 145, 132, 178, 165, 190, 210, 198, 225, 242, 218, 260, 245, 278, 290, 265, 312, 298, 325, 340, 318, 355, 342, 380],
    toolUsage: [
      { tool: 'Knowledge Search', count: 3841, pct: 40.2 },
      { tool: 'CRM Lookup',       count: 2400, pct: 25.1 },
      { tool: 'Email Sender',     count: 1462, pct: 15.3 },
      { tool: 'Rate Retriever',   count: 975,  pct: 10.2 },
      { tool: 'Others',           count: 879,  pct: 9.2 },
    ],
    recentFailures: [
      { title: 'External API timeout', description: 'CRM lookup exceeded 30s threshold', time: '10 min ago', severity: 'high' },
      { title: 'Rate limit exceeded', description: 'OpenAI API rate limit hit during peak', time: '42 min ago', severity: 'medium' },
      { title: 'Context window exceeded', description: 'Ticket thread too long for model context', time: '1h ago', severity: 'medium' },
    ],
    agentDetails: {
      agentId: 'agent_001',
      type: 'Support',
      model: 'GPT-4o',
      created: 'Jan 12, 2025',
      environment: 'Production',
      owner: 'CX Team',
      lastUpdated: '2 minutes ago',
    },
  },
  {
    id: 'agent-research',
    name: 'Research Agent',
    description: 'Deep research pipeline — web search, document parsing, synthesis and citation generation.',
    status: 'healthy',
    tags: ['production', 'internal', 'claude'],
    successRate: 94.2,
    latencyP95Ms: 14200,
    totalCostMtd: 621,
    errorRate: 5.8,
    runsLast24h: 923,
    activeRuns: 1,
    successRateDelta: 1.2,
    latencyDelta: -2.4,
    costDelta: 22.1,
    errorRateDelta: -1.2,
    executions: [
      makeExec('r1', 0.4,  'success', 'claude-3-5-sonnet', 12400, 0.089, 8),
      makeExec('r2', 1.0,  'failed',  'claude-3-5-sonnet', 4100,  0.031, 3, 'Web search quota exceeded'),
      makeExec('r3', 1.8,  'success', 'claude-3-5-sonnet', 15800, 0.112, 11),
      makeExec('r4', 2.4,  'timeout', 'claude-3-5-sonnet', 30000, 0.148, 6, 'Execution timeout exceeded 30s'),
      makeExec('r5', 3.1,  'success', 'gpt-4o',            11200, 0.078, 7),
      makeExec('r6', 4.0,  'failed',  'claude-3-5-sonnet', 2800,  0.021, 2, 'PDF parsing error'),
      makeExec('r7', 4.9,  'success', 'claude-3-5-sonnet', 13600, 0.097, 9),
      makeExec('r8', 6.2,  'success', 'claude-3-5-sonnet', 16200, 0.118, 12),
    ],
    toolCalls: [
      { tool: 'web_search',     count: 4102, avgDurationMs: 820,  errorRate: 4.2 },
      { tool: 'parse_pdf',      count: 1841, avgDurationMs: 1240, errorRate: 8.1 },
      { tool: 'summarize_doc',  count: 923,  avgDurationMs: 380,  errorRate: 1.4 },
      { tool: 'cite_source',    count: 2104, avgDurationMs: 60,   errorRate: 0.3 },
      { tool: 'write_report',   count: 782,  avgDurationMs: 2100, errorRate: 2.8 },
    ],
    modelUsage: [
      { model: 'claude-3-5-sonnet', requests: 731, tokens: 7800000, cost: 521, pct: 83.9 },
      { model: 'gpt-4o',           requests: 142, tokens: 1200000, cost: 80,  pct: 12.9 },
      { model: 'gemini-1.5-pro',   requests: 50,  tokens: 280000,   cost: 20,  pct: 3.2 },
    ],
    topFailureReasons: [
      { reason: 'Web search quota exceeded', count: 42 },
      { reason: 'Execution timeout',         count: 38 },
      { reason: 'PDF parsing error',         count: 14 },
      { reason: 'Context window exceeded',   count: 4 },
    ],
    type: 'Research',
    environment: 'Production',
    owner: 'Research Team',
    model: 'Claude-3.5-sonnet',
    agentId: 'agent_002',
    createdAt: 'Feb 3, 2025',
    lastUpdatedAt: '15 minutes ago',
    latencyP50Ms: 11800,
    totalCost24h: 9820,
    totalTokens24h: 88700000,
    totalRequests24h: 5214,
    trendSparkline: [80, 85, 82, 88, 92, 89, 91, 94, 90, 93, 94, 94],
    activityTimeline: [
      { time: '10:45 AM', action: 'Market research report generated', status: 'success', duration: '24.1s' },
      { time: '10:40 AM', action: 'Web search completed', status: 'success', duration: '3.8s' },
      { time: '10:35 AM', action: 'PDF parsing — 3 documents', status: 'success', duration: '11.2s' },
      { time: '10:30 AM', action: 'Citation generation', status: 'success', duration: '2.4s' },
      { time: '10:25 AM', action: 'Search quota warning', status: 'warning', duration: '0.5s' },
      { time: '10:20 AM', action: 'Report synthesis completed', status: 'success', duration: '18.7s' },
    ],
    requestVolume: [80, 95, 88, 102, 115, 98, 125, 118, 132, 145, 138, 158, 162, 148, 172, 165, 185, 178, 195, 210, 198, 215, 225, 240],
    toolUsage: [
      { tool: 'Web Search',    count: 4102, pct: 44.5 },
      { tool: 'PDF Parser',    count: 1841, pct: 19.9 },
      { tool: 'Cite Source',   count: 2104, pct: 22.8 },
      { tool: 'Write Report',  count: 782,  pct: 8.5 },
      { tool: 'Others',        count: 393,  pct: 4.3 },
    ],
    recentFailures: [
      { title: 'Web search quota exceeded', description: 'Daily search API quota hit at 85%', time: '25 min ago', severity: 'high' },
      { title: 'PDF parse error', description: 'Corrupted PDF file rejected', time: '2h ago', severity: 'medium' },
      { title: 'Execution timeout', description: 'Complex synthesis exceeded 30s', time: '3h ago', severity: 'medium' },
    ],
    agentDetails: {
      agentId: 'agent_002',
      type: 'Research',
      model: 'Claude-3.5-sonnet',
      created: 'Feb 3, 2025',
      environment: 'Production',
      owner: 'Research Team',
      lastUpdated: '15 minutes ago',
    },
  },
  {
    id: 'agent-sales',
    name: 'Sales Copilot',
    description: 'AI-driven sales assistant — lead scoring, outreach drafting, and deal recommendations.',
    status: 'warning',
    tags: ['production', 'sales', 'gpt-4o'],
    successRate: 88.4,
    latencyP95Ms: 3800,
    totalCostMtd: 510,
    errorRate: 11.6,
    runsLast24h: 742,
    activeRuns: 2,
    successRateDelta: -3.2,
    latencyDelta: 12.4,
    costDelta: 8.1,
    errorRateDelta: 3.2,
    executions: [
      makeExec('sa1', 0.3,  'success', 'gpt-4o', 2800, 0.033, 4),
      makeExec('sa2', 0.8,  'failed',  'gpt-4o', 1200, 0.014, 2, 'CRM API timeout'),
      makeExec('sa3', 1.5,  'success', 'gpt-4o', 3100, 0.037, 5),
      makeExec('sa4', 2.1,  'failed',  'gpt-4o', 850,  0.010, 1, 'Lead scoring model error'),
      makeExec('sa5', 2.9,  'success', 'gpt-4o', 2950, 0.035, 4),
      makeExec('sa6', 3.8,  'success', 'gpt-4o', 3200, 0.038, 5),
    ],
    toolCalls: [
      { tool: 'score_lead',    count: 2100, avgDurationMs: 420, errorRate: 8.4 },
      { tool: 'draft_email',   count: 1850, avgDurationMs: 680, errorRate: 3.1 },
      { tool: 'crm_lookup',    count: 742,  avgDurationMs: 950, errorRate: 12.8 },
      { tool: 'deal_forecast', count: 620,  avgDurationMs: 340, errorRate: 5.2 },
    ],
    modelUsage: [
      { model: 'gpt-4o',      requests: 680, tokens: 4200000, cost: 445, pct: 87.3 },
      { model: 'gpt-4o-mini', requests: 62,  tokens: 480000,  cost: 65,  pct: 12.7 },
    ],
    topFailureReasons: [
      { reason: 'CRM API timeout',          count: 54 },
      { reason: 'Lead scoring model error', count: 31 },
      { reason: 'Rate limit exceeded',      count: 8 },
    ],
    type: 'Sales',
    environment: 'Production',
    owner: 'Sales Ops',
    model: 'GPT-4o',
    agentId: 'agent_003',
    createdAt: 'Mar 7, 2025',
    lastUpdatedAt: '1 hour ago',
    latencyP50Ms: 3200,
    totalCost24h: 7840,
    totalTokens24h: 62100000,
    totalRequests24h: 4102,
    trendSparkline: [92, 88, 85, 90, 86, 82, 80, 84, 81, 85, 87, 88],
    activityTimeline: [
      { time: '10:55 AM', action: 'Lead scored — Enterprise tier', status: 'success', duration: '4.2s' },
      { time: '10:50 AM', action: 'CRM lookup timeout', status: 'error', duration: '30s' },
      { time: '10:45 AM', action: 'Outreach email drafted', status: 'success', duration: '7.8s' },
      { time: '10:40 AM', action: 'Deal forecast updated', status: 'slow', duration: '22.1s' },
      { time: '10:35 AM', action: 'Pipeline analysis', status: 'success', duration: '9.4s' },
      { time: '10:30 AM', action: 'Lead qualification failed', status: 'error', duration: '2.1s' },
    ],
    requestVolume: [55, 62, 58, 70, 65, 72, 80, 78, 85, 90, 88, 95, 92, 98, 88, 102, 95, 110, 105, 118, 112, 125, 120, 132],
    toolUsage: [
      { tool: 'Lead Scorer',   count: 2100, pct: 39.8 },
      { tool: 'Email Drafter', count: 1850, pct: 35.1 },
      { tool: 'CRM Lookup',    count: 742,  pct: 14.1 },
      { tool: 'Deal Forecast', count: 620,  pct: 11.0 },
    ],
    recentFailures: [
      { title: 'CRM API timeout', description: 'Salesforce API unresponsive for 2 min', time: '50 min ago', severity: 'critical' },
      { title: 'Lead scoring error', description: 'ML model returned invalid score', time: '2h ago', severity: 'high' },
      { title: 'Rate limit exceeded', description: 'API quota hit during sales rush', time: '4h ago', severity: 'medium' },
    ],
    agentDetails: {
      agentId: 'agent_003',
      type: 'Sales',
      model: 'GPT-4o',
      created: 'Mar 7, 2025',
      environment: 'Production',
      owner: 'Sales Ops',
      lastUpdated: '1 hour ago',
    },
  },
  {
    id: 'agent-code-review',
    name: 'Content Generator',
    description: 'Automated content creation — blog posts, product descriptions, and marketing copy at scale.',
    status: 'healthy',
    tags: ['production', 'content', 'gpt-4o'],
    successRate: 99.1,
    latencyP95Ms: 4800,
    totalCostMtd: 421,
    errorRate: 0.9,
    runsLast24h: 2103,
    activeRuns: 7,
    successRateDelta: 0.2,
    latencyDelta: -1.8,
    costDelta: 5.4,
    errorRateDelta: -0.2,
    executions: [
      makeExec('c1', 0.1, 'success', 'gpt-4o', 3840, 0.028, 5),
      makeExec('c2', 0.3, 'success', 'gpt-4o', 4200, 0.032, 6),
      makeExec('c3', 0.6, 'success', 'gpt-4o', 3640, 0.027, 4),
      makeExec('c4', 1.0, 'success', 'gpt-4o', 5100, 0.038, 8),
      makeExec('c5', 1.4, 'failed',  'gpt-4o', 720,  0.005, 1, 'Git diff parse error'),
      makeExec('c6', 2.0, 'success', 'gpt-4o', 4400, 0.033, 6),
      makeExec('c7', 2.8, 'success', 'gpt-4o', 3800, 0.029, 5),
      makeExec('c8', 3.6, 'success', 'gpt-4o', 4600, 0.035, 7),
    ],
    toolCalls: [
      { tool: 'read_pr_diff',        count: 2103, avgDurationMs: 180,  errorRate: 0.5 },
      { tool: 'run_static_analysis', count: 2103, avgDurationMs: 1240, errorRate: 1.2 },
      { tool: 'check_security',      count: 1841, avgDurationMs: 680,  errorRate: 0.8 },
      { tool: 'post_comment',        count: 2084, avgDurationMs: 220,  errorRate: 0.3 },
    ],
    modelUsage: [
      { model: 'gpt-4o',        requests: 2041, tokens: 5800000, cost: 398, pct: 94.5 },
      { model: 'gpt-3.5-turbo', requests: 62,   tokens: 410000,  cost: 23,  pct: 5.5 },
    ],
    topFailureReasons: [
      { reason: 'Git diff parse error',  count: 12 },
      { reason: 'Rate limit exceeded',   count: 7 },
    ],
    type: 'Content',
    environment: 'Production',
    owner: 'Marketing',
    model: 'GPT-4o',
    agentId: 'agent_004',
    createdAt: 'Dec 18, 2024',
    lastUpdatedAt: '5 minutes ago',
    latencyP50Ms: 3900,
    totalCost24h: 5210,
    totalTokens24h: 48200000,
    totalRequests24h: 3841,
    trendSparkline: [95, 97, 96, 98, 97, 99, 98, 99, 98, 99, 99, 99],
    activityTimeline: [
      { time: '11:00 AM', action: 'Blog post generated — 1200 words', status: 'success', duration: '18.4s' },
      { time: '10:55 AM', action: 'Product description batch completed', status: 'success', duration: '24.7s' },
      { time: '10:50 AM', action: 'SEO optimization applied', status: 'success', duration: '5.2s' },
      { time: '10:45 AM', action: 'Image alt text generated', status: 'success', duration: '3.1s' },
      { time: '10:40 AM', action: 'Social media captions drafted', status: 'success', duration: '8.9s' },
      { time: '10:35 AM', action: 'Content review completed', status: 'success', duration: '12.3s' },
    ],
    requestVolume: [145, 162, 155, 178, 192, 185, 210, 205, 225, 238, 228, 250, 242, 265, 258, 280, 272, 295, 288, 310, 302, 325, 318, 340],
    toolUsage: [
      { tool: 'Text Generator', count: 4200, pct: 48.2 },
      { tool: 'SEO Optimizer',  count: 2103, pct: 24.1 },
      { tool: 'Image Tagger',   count: 1841, pct: 21.1 },
      { tool: 'Others',         count: 579,  pct: 6.6 },
    ],
    recentFailures: [
      { title: 'Token limit exceeded', description: 'Long-form content hit context window', time: '3h ago', severity: 'medium' },
      { title: 'Rate limit exceeded', description: 'Batch job triggered rate limiting', time: '8h ago', severity: 'medium' },
    ],
    agentDetails: {
      agentId: 'agent_004',
      type: 'Content',
      model: 'GPT-4o',
      created: 'Dec 18, 2024',
      environment: 'Production',
      owner: 'Marketing',
      lastUpdated: '5 minutes ago',
    },
  },
  {
    id: 'agent-summary',
    name: 'Data Analyst',
    description: 'Automated analytics — SQL generation, data insights extraction and visual reporting.',
    status: 'unhealthy',
    tags: ['staging', 'analytics', 'claude'],
    successRate: 72.4,
    latencyP95Ms: 8400,
    totalCostMtd: 298,
    errorRate: 27.6,
    runsLast24h: 4200,
    activeRuns: 0,
    successRateDelta: -18.4,
    latencyDelta: 42.1,
    costDelta: 2.1,
    errorRateDelta: 18.4,
    executions: [
      makeExec('s1', 1.0, 'success', 'claude-3-5-sonnet', 6800, 0.048, 4),
      makeExec('s2', 1.5, 'failed',  'claude-3-5-sonnet', 1200, 0.008, 1, 'Database connection refused'),
      makeExec('s3', 2.1, 'failed',  'claude-3-5-sonnet', 980,  0.007, 1, 'Database connection refused'),
      makeExec('s4', 2.8, 'success', 'claude-3-5-sonnet', 7400, 0.052, 5),
      makeExec('s5', 3.4, 'timeout', 'claude-3-5-sonnet', 30000, 0.068, 3, 'Query execution timeout'),
    ],
    toolCalls: [
      { tool: 'gen_sql',        count: 4200, avgDurationMs: 420, errorRate: 24.1 },
      { tool: 'run_query',      count: 3800, avgDurationMs: 2400, errorRate: 31.2 },
      { tool: 'visualize_data', count: 2100, avgDurationMs: 850,  errorRate: 18.4 },
      { tool: 'export_report',  count: 1840, avgDurationMs: 380,  errorRate: 8.2 },
    ],
    modelUsage: [
      { model: 'claude-3-5-sonnet', requests: 3840, tokens: 3200000, cost: 248, pct: 83.2 },
      { model: 'gpt-4o-mini',       requests: 360,  tokens: 480000,  cost: 50,  pct: 16.8 },
    ],
    topFailureReasons: [
      { reason: 'Database connection refused', count: 841 },
      { reason: 'Query execution timeout',     count: 320 },
      { reason: 'Invalid SQL generated',       count: 78 },
    ],
    type: 'Analytics',
    environment: 'Staging',
    owner: 'Data Team',
    model: 'Claude-3.5-sonnet',
    agentId: 'agent_005',
    createdAt: 'Apr 1, 2025',
    lastUpdatedAt: '3 hours ago',
    latencyP50Ms: 6200,
    totalCost24h: 2180,
    totalTokens24h: 28400000,
    totalRequests24h: 1842,
    trendSparkline: [95, 90, 88, 82, 78, 72, 68, 65, 70, 68, 72, 72],
    activityTimeline: [
      { time: '08:30 AM', action: 'SQL query failed — DB connection', status: 'error', duration: '0.8s' },
      { time: '08:25 AM', action: 'SQL query failed — DB connection', status: 'error', duration: '0.9s' },
      { time: '08:20 AM', action: 'Dashboard report generated', status: 'success', duration: '14.2s' },
      { time: '08:15 AM', action: 'Data visualization timeout', status: 'error', duration: '30s' },
      { time: '08:10 AM', action: 'Analytics query completed', status: 'slow', duration: '28.4s' },
      { time: '08:05 AM', action: 'Report export completed', status: 'success', duration: '5.1s' },
    ],
    requestVolume: [320, 298, 310, 285, 270, 245, 250, 240, 228, 215, 200, 188, 180, 172, 165, 158, 148, 140, 132, 125, 118, 112, 108, 100],
    toolUsage: [
      { tool: 'SQL Generator', count: 4200, pct: 36.2 },
      { tool: 'Query Runner',  count: 3800, pct: 32.8 },
      { tool: 'Data Viz',      count: 2100, pct: 18.1 },
      { tool: 'Report Export', count: 1840, pct: 12.9 },
    ],
    recentFailures: [
      { title: 'Database connection refused', description: 'Staging DB down — connection reset', time: '30 min ago', severity: 'critical' },
      { title: 'Query execution timeout', description: 'Complex JOIN exceeded 30s limit', time: '45 min ago', severity: 'high' },
      { title: 'Invalid SQL generated', description: 'Model hallucinated non-existent column', time: '1h ago', severity: 'medium' },
    ],
    agentDetails: {
      agentId: 'agent_005',
      type: 'Analytics',
      model: 'Claude-3.5-sonnet',
      created: 'Apr 1, 2025',
      environment: 'Staging',
      owner: 'Data Team',
      lastUpdated: '3 hours ago',
    },
  },
  {
    id: 'agent-monitoring',
    name: 'Monitoring Agent',
    description: 'Continuously monitors system health, anomaly detection and auto-alert generation.',
    status: 'unhealthy',
    tags: ['ops', 'internal', 'gpt-4o'],
    successRate: 72.1,
    latencyP95Ms: 8400,
    totalCostMtd: 63,
    errorRate: 27.9,
    runsLast24h: 14820,
    activeRuns: 2,
    successRateDelta: -18.4,
    latencyDelta: 42.1,
    costDelta: 31.2,
    errorRateDelta: 18.4,
    executions: [
      makeExec('m1', 0.05, 'success', 'gpt-4o', 4200,  0.031, 4),
      makeExec('m2', 0.1,  'failed',  'gpt-4o', 1840,  0.014, 2, 'Metrics API unreachable'),
      makeExec('m3', 0.15, 'failed',  'gpt-4o', 2100,  0.016, 2, 'Metrics API unreachable'),
      makeExec('m4', 0.2,  'failed',  'gpt-4o', 980,   0.007, 1, 'Metrics API unreachable'),
      makeExec('m5', 0.25, 'success', 'gpt-4o', 3800,  0.028, 3),
      makeExec('m6', 0.3,  'timeout', 'gpt-4o', 30000, 0.042, 5, 'Execution timeout exceeded 30s'),
      makeExec('m7', 0.35, 'failed',  'gpt-4o', 1240,  0.009, 1, 'Metrics API unreachable'),
      makeExec('m8', 0.4,  'success', 'gpt-4o', 5100,  0.038, 6),
    ],
    toolCalls: [
      { tool: 'query_metrics',   count: 14820, avgDurationMs: 380,  errorRate: 28.1 },
      { tool: 'check_threshold', count: 10692, avgDurationMs: 42,   errorRate: 0.4 },
      { tool: 'fire_alert',      count: 1482,  avgDurationMs: 120,  errorRate: 1.8 },
      { tool: 'send_webhook',    count: 892,   avgDurationMs: 640,  errorRate: 12.4 },
    ],
    modelUsage: [
      { model: 'gpt-4o',      requests: 12480, tokens: 680000, cost: 52, pct: 82.6 },
      { model: 'gpt-4o-mini', requests: 2340,  tokens: 140000, cost: 11, pct: 17.4 },
    ],
    topFailureReasons: [
      { reason: 'Metrics API unreachable', count: 2841 },
      { reason: 'Execution timeout',       count: 481 },
      { reason: 'Send webhook failed',     count: 110 },
    ],
    type: 'Analytics',
    environment: 'Production',
    owner: 'Ops Team',
    model: 'GPT-4o',
    agentId: 'agent_006',
    createdAt: 'Nov 5, 2024',
    lastUpdatedAt: '6 hours ago',
    latencyP50Ms: 5800,
    totalCost24h: 3120,
    totalTokens24h: 18900000,
    totalRequests24h: 14820,
    trendSparkline: [98, 95, 90, 85, 80, 75, 72, 68, 65, 70, 72, 72],
    activityTimeline: [
      { time: '06:00 AM', action: 'Metrics API unreachable', status: 'error', duration: '0.5s' },
      { time: '05:58 AM', action: 'Alert fired — high error rate', status: 'warning', duration: '1.2s' },
      { time: '05:55 AM', action: 'Health check completed', status: 'success', duration: '4.8s' },
      { time: '05:52 AM', action: 'Webhook delivery failed', status: 'error', duration: '30s' },
      { time: '05:50 AM', action: 'Anomaly detected in CPU spike', status: 'warning', duration: '2.1s' },
      { time: '05:48 AM', action: 'Threshold check passed', status: 'success', duration: '0.4s' },
    ],
    requestVolume: [480, 520, 510, 545, 530, 562, 548, 580, 565, 592, 578, 610, 598, 625, 612, 640, 628, 655, 642, 668, 655, 680, 668, 692],
    toolUsage: [
      { tool: 'Query Metrics',    count: 14820, pct: 54.9 },
      { tool: 'Check Threshold',  count: 10692, pct: 39.6 },
      { tool: 'Fire Alert',       count: 1482,  pct: 5.5 },
    ],
    recentFailures: [
      { title: 'Metrics API unreachable', description: 'Primary metrics endpoint returning 503', time: '4 min ago', severity: 'critical' },
      { title: 'Webhook delivery failed', description: 'PagerDuty integration timed out', time: '10 min ago', severity: 'high' },
      { title: 'Execution timeout', description: 'Complex anomaly scan exceeded limit', time: '35 min ago', severity: 'medium' },
    ],
    agentDetails: {
      agentId: 'agent_006',
      type: 'Analytics',
      model: 'GPT-4o',
      created: 'Nov 5, 2024',
      environment: 'Production',
      owner: 'Ops Team',
      lastUpdated: '6 hours ago',
    },
  },
];

export function getAgentById(id: string): Agent | undefined {
  return MOCK_AGENTS.find((a) => a.id === id);
}
