export type ErrorSeverity = 'high' | 'medium' | 'low';

export interface AgentError {
  id: string;
  message: string;
  severity: ErrorSeverity;
  affectedTraces: number;
  occurrences: number;
  firstSeen: string;
  lastSeen: string;
  agent: string;
}

export const MOCK_ERRORS: AgentError[] = [
  {
    id: 'err-001',
    message: 'RateLimitError: OpenAI API rate limit exceeded — 429 Too Many Requests after 3 retries',
    severity: 'high',
    affectedTraces: 142,
    occurrences: 318,
    firstSeen: 'May 12, 8:14 AM',
    lastSeen: 'May 13, 10:22 AM',
    agent: 'Support Agent',
  },
  {
    id: 'err-002',
    message: 'ToolTimeoutError: tool.email_send exceeded 5000ms timeout — SMTP connection refused',
    severity: 'high',
    affectedTraces: 87,
    occurrences: 204,
    firstSeen: 'May 12, 11:32 AM',
    lastSeen: 'May 13, 10:15 AM',
    agent: 'Sales Copilot',
  },
  {
    id: 'err-003',
    message: 'ContextLengthError: Input exceeds model max context window (128k tokens) — truncation failed',
    severity: 'high',
    affectedTraces: 63,
    occurrences: 119,
    firstSeen: 'May 12, 2:45 PM',
    lastSeen: 'May 13, 9:58 AM',
    agent: 'Research Agent',
  },
  {
    id: 'err-004',
    message: 'ToolAuthError: CRM API credentials invalid or expired — tool.crm_lookup returned 401',
    severity: 'medium',
    affectedTraces: 54,
    occurrences: 98,
    firstSeen: 'May 13, 6:20 AM',
    lastSeen: 'May 13, 10:18 AM',
    agent: 'Sales Copilot',
  },
  {
    id: 'err-005',
    message: 'ParseError: LLM output failed JSON schema validation — missing required field "intent"',
    severity: 'medium',
    affectedTraces: 41,
    occurrences: 87,
    firstSeen: 'May 12, 4:10 PM',
    lastSeen: 'May 13, 10:05 AM',
    agent: 'Support Agent',
  },
  {
    id: 'err-006',
    message: 'DatabaseConnectionError: PostgreSQL connection pool exhausted — max_connections reached',
    severity: 'medium',
    affectedTraces: 38,
    occurrences: 72,
    firstSeen: 'May 12, 9:48 AM',
    lastSeen: 'May 13, 9:41 AM',
    agent: 'Data Analyst',
  },
  {
    id: 'err-007',
    message: 'WebSearchError: Search provider returned empty results for query — fallback source unavailable',
    severity: 'low',
    affectedTraces: 29,
    occurrences: 54,
    firstSeen: 'May 12, 3:22 PM',
    lastSeen: 'May 13, 8:57 AM',
    agent: 'Research Agent',
  },
  {
    id: 'err-008',
    message: 'PlagiarismCheckTimeout: External plagiarism service unresponsive after 3000ms',
    severity: 'low',
    affectedTraces: 18,
    occurrences: 31,
    firstSeen: 'May 13, 1:15 AM',
    lastSeen: 'May 13, 10:12 AM',
    agent: 'Content Generator',
  },
];

export const ERROR_TREND_DATA: number[] = [
  12, 18, 9, 14, 22, 16, 8, 11, 25, 31, 28, 19,
  24, 37, 42, 35, 29, 44, 38, 52, 48, 41, 36, 30,
];

export const TOP_AFFECTED_AGENTS: { agent: string; count: number }[] = [
  { agent: 'Support Agent', count: 183 },
  { agent: 'Sales Copilot', count: 141 },
  { agent: 'Research Agent', count: 92 },
  { agent: 'Data Analyst', count: 38 },
  { agent: 'Content Generator', count: 18 },
];
