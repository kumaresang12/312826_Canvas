export type TraceStatus = 'success' | 'error' | 'running';

export interface Span {
  id: string;
  name: string;
  durationMs: number;
  startOffsetMs: number;
  status: 'success' | 'error' | 'running';
  type: 'llm' | 'tool' | 'agent' | 'retry';
}

export interface Trace {
  id: string;
  agent: string;
  status: TraceStatus;
  startTime: string;
  durationS: number;
  totalSpans: number;
  inputTokens: number;
  outputTokens: number;
  cost: number;
  spans: Span[];
}

export const MOCK_TRACES: Trace[] = [
  {
    id: 'trc-a1b2c3d4',
    agent: 'Support Agent',
    status: 'success',
    startTime: 'May 13, 10:24:21 AM',
    durationS: 3.42,
    totalSpans: 8,
    inputTokens: 1240,
    outputTokens: 380,
    cost: 0.0042,
    spans: [
      { id: 's1', name: 'agent.init', durationMs: 120, startOffsetMs: 0, status: 'success', type: 'agent' },
      { id: 's2', name: 'llm.classify_intent', durationMs: 480, startOffsetMs: 130, status: 'success', type: 'llm' },
      { id: 's3', name: 'tool.search_kb', durationMs: 210, startOffsetMs: 620, status: 'success', type: 'tool' },
      { id: 's4', name: 'llm.draft_response', durationMs: 920, startOffsetMs: 840, status: 'success', type: 'llm' },
      { id: 's5', name: 'tool.check_sentiment', durationMs: 180, startOffsetMs: 1770, status: 'success', type: 'tool' },
      { id: 's6', name: 'llm.refine_response', durationMs: 640, startOffsetMs: 1960, status: 'success', type: 'llm' },
      { id: 's7', name: 'tool.send_reply', durationMs: 95, startOffsetMs: 2610, status: 'success', type: 'tool' },
      { id: 's8', name: 'agent.finalize', durationMs: 85, startOffsetMs: 2715, status: 'success', type: 'agent' },
    ],
  },
  {
    id: 'trc-e5f6g7h8',
    agent: 'Research Agent',
    status: 'success',
    startTime: 'May 13, 10:18:05 AM',
    durationS: 12.87,
    totalSpans: 18,
    inputTokens: 4820,
    outputTokens: 1640,
    cost: 0.0198,
    spans: [
      { id: 's1', name: 'agent.init', durationMs: 95, startOffsetMs: 0, status: 'success', type: 'agent' },
      { id: 's2', name: 'llm.plan_research', durationMs: 880, startOffsetMs: 100, status: 'success', type: 'llm' },
      { id: 's3', name: 'tool.web_search', durationMs: 1240, startOffsetMs: 990, status: 'success', type: 'tool' },
      { id: 's4', name: 'tool.web_search', durationMs: 980, startOffsetMs: 2240, status: 'success', type: 'tool' },
      { id: 's5', name: 'llm.summarize_sources', durationMs: 1420, startOffsetMs: 3230, status: 'success', type: 'llm' },
      { id: 's6', name: 'tool.web_search', durationMs: 1100, startOffsetMs: 4660, status: 'success', type: 'tool' },
      { id: 's7', name: 'tool.scrape_page', durationMs: 760, startOffsetMs: 5770, status: 'success', type: 'tool' },
      { id: 's8', name: 'llm.extract_facts', durationMs: 1180, startOffsetMs: 6540, status: 'success', type: 'llm' },
      { id: 's9', name: 'llm.synthesize', durationMs: 1820, startOffsetMs: 7730, status: 'success', type: 'llm' },
      { id: 's10', name: 'tool.format_output', durationMs: 240, startOffsetMs: 9560, status: 'success', type: 'tool' },
      { id: 's11', name: 'llm.final_polish', durationMs: 980, startOffsetMs: 9810, status: 'success', type: 'llm' },
      { id: 's12', name: 'agent.finalize', durationMs: 110, startOffsetMs: 10800, status: 'success', type: 'agent' },
    ],
  },
  {
    id: 'trc-i9j0k1l2',
    agent: 'Sales Copilot',
    status: 'error',
    startTime: 'May 13, 10:15:44 AM',
    durationS: 5.18,
    totalSpans: 12,
    inputTokens: 2180,
    outputTokens: 520,
    cost: 0.0087,
    spans: [
      { id: 's1', name: 'agent.init', durationMs: 88, startOffsetMs: 0, status: 'success', type: 'agent' },
      { id: 's2', name: 'llm.analyze_lead', durationMs: 640, startOffsetMs: 90, status: 'success', type: 'llm' },
      { id: 's3', name: 'tool.crm_lookup', durationMs: 320, startOffsetMs: 740, status: 'success', type: 'tool' },
      { id: 's4', name: 'llm.draft_pitch', durationMs: 880, startOffsetMs: 1070, status: 'success', type: 'llm' },
      { id: 's5', name: 'tool.email_send', durationMs: 450, startOffsetMs: 1960, status: 'error', type: 'tool' },
      { id: 's6', name: 'agent.retry', durationMs: 200, startOffsetMs: 2420, status: 'success', type: 'retry' },
      { id: 's7', name: 'tool.email_send', durationMs: 480, startOffsetMs: 2630, status: 'error', type: 'tool' },
      { id: 's8', name: 'agent.retry', durationMs: 200, startOffsetMs: 3120, status: 'success', type: 'retry' },
      { id: 's9', name: 'tool.email_send', durationMs: 490, startOffsetMs: 3330, status: 'error', type: 'tool' },
      { id: 's10', name: 'llm.fallback_plan', durationMs: 720, startOffsetMs: 3830, status: 'success', type: 'llm' },
      { id: 's11', name: 'tool.slack_notify', durationMs: 150, startOffsetMs: 4560, status: 'success', type: 'tool' },
      { id: 's12', name: 'agent.finalize_error', durationMs: 110, startOffsetMs: 4720, status: 'error', type: 'agent' },
    ],
  },
  {
    id: 'trc-m3n4o5p6',
    agent: 'Content Generator',
    status: 'success',
    startTime: 'May 13, 10:12:30 AM',
    durationS: 8.64,
    totalSpans: 14,
    inputTokens: 3640,
    outputTokens: 2840,
    cost: 0.0312,
    spans: [
      { id: 's1', name: 'agent.init', durationMs: 72, startOffsetMs: 0, status: 'success', type: 'agent' },
      { id: 's2', name: 'llm.outline', durationMs: 720, startOffsetMs: 80, status: 'success', type: 'llm' },
      { id: 's3', name: 'tool.brand_check', durationMs: 180, startOffsetMs: 810, status: 'success', type: 'tool' },
      { id: 's4', name: 'llm.write_intro', durationMs: 1040, startOffsetMs: 1000, status: 'success', type: 'llm' },
      { id: 's5', name: 'llm.write_body_1', durationMs: 1280, startOffsetMs: 2050, status: 'success', type: 'llm' },
      { id: 's6', name: 'llm.write_body_2', durationMs: 1160, startOffsetMs: 3340, status: 'success', type: 'llm' },
      { id: 's7', name: 'tool.seo_check', durationMs: 240, startOffsetMs: 4510, status: 'success', type: 'tool' },
      { id: 's8', name: 'llm.write_conclusion', durationMs: 840, startOffsetMs: 4760, status: 'success', type: 'llm' },
      { id: 's9', name: 'llm.proofread', durationMs: 960, startOffsetMs: 5610, status: 'success', type: 'llm' },
      { id: 's10', name: 'tool.plagiarism_check', durationMs: 420, startOffsetMs: 6580, status: 'success', type: 'tool' },
      { id: 's11', name: 'tool.image_suggest', durationMs: 320, startOffsetMs: 7010, status: 'success', type: 'tool' },
      { id: 's12', name: 'agent.finalize', durationMs: 88, startOffsetMs: 7340, status: 'success', type: 'agent' },
    ],
  },
  {
    id: 'trc-q7r8s9t0',
    agent: 'Data Analyst',
    status: 'running',
    startTime: 'May 13, 10:24:10 AM',
    durationS: 4.20,
    totalSpans: 6,
    inputTokens: 1820,
    outputTokens: 0,
    cost: 0.0061,
    spans: [
      { id: 's1', name: 'agent.init', durationMs: 80, startOffsetMs: 0, status: 'success', type: 'agent' },
      { id: 's2', name: 'tool.sql_query', durationMs: 640, startOffsetMs: 90, status: 'success', type: 'tool' },
      { id: 's3', name: 'llm.analyze_data', durationMs: 1480, startOffsetMs: 740, status: 'success', type: 'llm' },
      { id: 's4', name: 'tool.chart_gen', durationMs: 380, startOffsetMs: 2230, status: 'success', type: 'tool' },
      { id: 's5', name: 'llm.write_insights', durationMs: 0, startOffsetMs: 2620, status: 'running', type: 'llm' },
      { id: 's6', name: 'agent.finalize', durationMs: 0, startOffsetMs: 2620, status: 'running', type: 'agent' },
    ],
  },
  {
    id: 'trc-u1v2w3x4',
    agent: 'Support Agent',
    status: 'error',
    startTime: 'May 13, 10:08:55 AM',
    durationS: 7.32,
    totalSpans: 10,
    inputTokens: 1640,
    outputTokens: 280,
    cost: 0.0058,
    spans: [
      { id: 's1', name: 'agent.init', durationMs: 95, startOffsetMs: 0, status: 'success', type: 'agent' },
      { id: 's2', name: 'llm.classify_intent', durationMs: 520, startOffsetMs: 100, status: 'success', type: 'llm' },
      { id: 's3', name: 'tool.search_kb', durationMs: 280, startOffsetMs: 630, status: 'success', type: 'tool' },
      { id: 's4', name: 'tool.fetch_ticket', durationMs: 0, startOffsetMs: 920, status: 'error', type: 'tool' },
      { id: 's5', name: 'agent.retry', durationMs: 200, startOffsetMs: 930, status: 'success', type: 'retry' },
      { id: 's6', name: 'tool.fetch_ticket', durationMs: 0, startOffsetMs: 1140, status: 'error', type: 'tool' },
      { id: 's7', name: 'agent.retry', durationMs: 200, startOffsetMs: 1150, status: 'success', type: 'retry' },
      { id: 's8', name: 'tool.fetch_ticket', durationMs: 0, startOffsetMs: 1360, status: 'error', type: 'tool' },
      { id: 's9', name: 'llm.error_response', durationMs: 480, startOffsetMs: 1370, status: 'success', type: 'llm' },
      { id: 's10', name: 'agent.finalize_error', durationMs: 90, startOffsetMs: 1860, status: 'error', type: 'agent' },
    ],
  },
  {
    id: 'trc-y5z6a7b8',
    agent: 'Research Agent',
    status: 'success',
    startTime: 'May 13, 10:05:20 AM',
    durationS: 24.61,
    totalSpans: 28,
    inputTokens: 9820,
    outputTokens: 3480,
    cost: 0.0821,
    spans: [
      { id: 's1', name: 'agent.init', durationMs: 88, startOffsetMs: 0, status: 'success', type: 'agent' },
      { id: 's2', name: 'llm.plan_research', durationMs: 920, startOffsetMs: 90, status: 'success', type: 'llm' },
      { id: 's3', name: 'tool.web_search', durationMs: 1380, startOffsetMs: 1020, status: 'success', type: 'tool' },
      { id: 's4', name: 'tool.web_search', durationMs: 1240, startOffsetMs: 2410, status: 'success', type: 'tool' },
      { id: 's5', name: 'tool.scrape_page', durationMs: 820, startOffsetMs: 3660, status: 'success', type: 'tool' },
      { id: 's6', name: 'llm.summarize_sources', durationMs: 1640, startOffsetMs: 4490, status: 'success', type: 'llm' },
      { id: 's7', name: 'tool.web_search', durationMs: 1180, startOffsetMs: 6140, status: 'success', type: 'tool' },
      { id: 's8', name: 'tool.scrape_page', durationMs: 740, startOffsetMs: 7330, status: 'success', type: 'tool' },
      { id: 's9', name: 'llm.extract_facts', durationMs: 1360, startOffsetMs: 8080, status: 'success', type: 'llm' },
      { id: 's10', name: 'tool.web_search', durationMs: 1020, startOffsetMs: 9450, status: 'success', type: 'tool' },
      { id: 's11', name: 'tool.database_query', durationMs: 480, startOffsetMs: 10480, status: 'success', type: 'tool' },
      { id: 's12', name: 'llm.analyze_data', durationMs: 1840, startOffsetMs: 10970, status: 'success', type: 'llm' },
      { id: 's13', name: 'tool.web_search', durationMs: 1100, startOffsetMs: 12820, status: 'success', type: 'tool' },
      { id: 's14', name: 'llm.synthesize', durationMs: 2120, startOffsetMs: 13930, status: 'success', type: 'llm' },
      { id: 's15', name: 'tool.format_output', durationMs: 280, startOffsetMs: 16060, status: 'success', type: 'tool' },
      { id: 's16', name: 'llm.final_polish', durationMs: 1480, startOffsetMs: 16350, status: 'success', type: 'llm' },
      { id: 's17', name: 'agent.finalize', durationMs: 120, startOffsetMs: 17840, status: 'success', type: 'agent' },
    ],
  },
  {
    id: 'trc-c9d0e1f2',
    agent: 'Data Analyst',
    status: 'success',
    startTime: 'May 13, 10:02:15 AM',
    durationS: 6.84,
    totalSpans: 9,
    inputTokens: 2640,
    outputTokens: 980,
    cost: 0.0142,
    spans: [
      { id: 's1', name: 'agent.init', durationMs: 78, startOffsetMs: 0, status: 'success', type: 'agent' },
      { id: 's2', name: 'tool.sql_query', durationMs: 720, startOffsetMs: 85, status: 'success', type: 'tool' },
      { id: 's3', name: 'tool.sql_query', durationMs: 580, startOffsetMs: 815, status: 'success', type: 'tool' },
      { id: 's4', name: 'llm.analyze_data', durationMs: 1620, startOffsetMs: 1405, status: 'success', type: 'llm' },
      { id: 's5', name: 'tool.chart_gen', durationMs: 420, startOffsetMs: 3035, status: 'success', type: 'tool' },
      { id: 's6', name: 'tool.chart_gen', durationMs: 380, startOffsetMs: 3465, status: 'success', type: 'tool' },
      { id: 's7', name: 'llm.write_insights', durationMs: 1280, startOffsetMs: 3855, status: 'success', type: 'llm' },
      { id: 's8', name: 'tool.export_pdf', durationMs: 360, startOffsetMs: 5145, status: 'success', type: 'tool' },
      { id: 's9', name: 'agent.finalize', durationMs: 92, startOffsetMs: 5515, status: 'success', type: 'agent' },
    ],
  },
];

export function getTraceById(id: string): Trace | undefined {
  return MOCK_TRACES.find((t) => t.id === id);
}
