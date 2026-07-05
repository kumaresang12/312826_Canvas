import type { Dashboard } from '../../types/controlPlane';

export const MOCK_DASHBOARDS: Dashboard[] = [
  {
    id: 'ai-ops-overview',
    title: 'AI Ops Overview',
    description: 'High-level view of LLM usage, latency, tokens, and cost across all models.',
    tags: ['overview', 'llm', 'latency'],
    widgets: [
      {
        id: 'w1',
        title: 'Total LLM Requests',
        type: 'metric-card',
        queryConfig: { metricName: 'total_llm_requests' },
        layout: { x: 0, y: 0, w: 3, h: 2 },
      },
      {
        id: 'w2',
        title: 'Avg Latency p95',
        type: 'metric-card',
        queryConfig: { metricName: 'avg_latency_p95' },
        layout: { x: 3, y: 0, w: 3, h: 2 },
      },
      {
        id: 'w3',
        title: 'Total Tokens',
        type: 'metric-card',
        queryConfig: { metricName: 'total_tokens' },
        layout: { x: 6, y: 0, w: 3, h: 2 },
      },
      {
        id: 'w4',
        title: 'Total Cost',
        type: 'metric-card',
        queryConfig: { metricName: 'total_cost' },
        layout: { x: 9, y: 0, w: 3, h: 2 },
      },
      {
        id: 'w5',
        title: 'LLM Latency over Time',
        type: 'line-chart',
        queryConfig: { metricName: 'llm_latency_p95' },
        layout: { x: 0, y: 2, w: 8, h: 5 },
      },
      {
        id: 'w6',
        title: 'Requests by Model',
        type: 'bar-chart',
        queryConfig: { metricName: 'llm_requests_by_model' },
        layout: { x: 8, y: 2, w: 4, h: 5 },
      },
      {
        id: 'w7',
        title: 'Token Usage Trend',
        type: 'area-chart',
        queryConfig: { metricName: 'token_usage_trend' },
        layout: { x: 0, y: 7, w: 9, h: 5 },
      },
      {
        id: 'w8',
        title: 'Agent Success Rate',
        type: 'gauge',
        queryConfig: { metricName: 'agent_success_rate' },
        layout: { x: 9, y: 7, w: 3, h: 5 },
      },
    ],
  },
  {
    id: 'cost-and-usage',
    title: 'Cost & Usage',
    description: 'Track AI spending, cost per model, and usage trends over time.',
    tags: ['cost', 'usage', 'billing'],
    widgets: [
      {
        id: 'c1',
        title: 'MTD Cost',
        type: 'metric-card',
        queryConfig: { metricName: 'mtd_cost' },
        layout: { x: 0, y: 0, w: 4, h: 2 },
      },
      {
        id: 'c2',
        title: 'Projected Month-End',
        type: 'metric-card',
        queryConfig: { metricName: 'projected_month_end' },
        layout: { x: 4, y: 0, w: 4, h: 2 },
      },
      {
        id: 'c3',
        title: 'Cost per 1K Tokens',
        type: 'metric-card',
        queryConfig: { metricName: 'cost_per_1k_tokens' },
        layout: { x: 8, y: 0, w: 4, h: 2 },
      },
      {
        id: 'c4',
        title: 'Daily Spend',
        type: 'area-chart',
        queryConfig: { metricName: 'daily_spend' },
        layout: { x: 0, y: 2, w: 8, h: 5 },
      },
      {
        id: 'c5',
        title: 'Cost by Model',
        type: 'bar-chart',
        queryConfig: { metricName: 'cost_by_model' },
        layout: { x: 8, y: 2, w: 4, h: 5 },
      },
      {
        id: 'c6',
        title: 'Top Agents by Cost',
        type: 'data-table',
        queryConfig: { metricName: 'top_agents_by_cost' },
        layout: { x: 0, y: 7, w: 12, h: 5 },
      },
    ],
  },
  {
    id: 'agent-monitoring',
    title: 'Agent Monitoring',
    description: 'Monitor agent runs, tool calls, HITL queue, and success rates.',
    tags: ['agents', 'hitl', 'monitoring'],
    widgets: [
      {
        id: 'a1',
        title: 'Agent Runs (24h)',
        type: 'metric-card',
        queryConfig: { metricName: 'agent_runs_24h' },
        layout: { x: 0, y: 0, w: 3, h: 2 },
      },
      {
        id: 'a2',
        title: 'Success Rate',
        type: 'gauge',
        queryConfig: { metricName: 'agent_success_rate' },
        layout: { x: 3, y: 0, w: 3, h: 5 },
      },
      {
        id: 'a3',
        title: 'HITL Pending',
        type: 'metric-card',
        queryConfig: { metricName: 'hitl_pending' },
        layout: { x: 6, y: 0, w: 3, h: 2 },
      },
      {
        id: 'a4',
        title: 'Avg Run Duration',
        type: 'metric-card',
        queryConfig: { metricName: 'avg_run_duration' },
        layout: { x: 9, y: 0, w: 3, h: 2 },
      },
      {
        id: 'a5',
        title: 'Run Duration p95',
        type: 'line-chart',
        queryConfig: { metricName: 'agent_run_duration_p95' },
        layout: { x: 0, y: 5, w: 6, h: 5 },
      },
      {
        id: 'a6',
        title: 'Tool Calls by Tool',
        type: 'bar-chart',
        queryConfig: { metricName: 'tool_calls_by_tool' },
        layout: { x: 6, y: 5, w: 6, h: 5 },
      },
      {
        id: 'a7',
        title: 'Agent Activity (24h)',
        type: 'heatmap',
        queryConfig: { metricName: 'agent_activity_heatmap' },
        layout: { x: 0, y: 10, w: 8, h: 5 },
      },
      {
        id: 'a8',
        title: 'Active Alerts',
        type: 'alert-list',
        queryConfig: { metricName: 'active_alerts' },
        layout: { x: 8, y: 10, w: 4, h: 5 },
      },
    ],
  },

  // ── Takeda dashboards ─────────────────────────────────────────────────────
  {
    id: 'takeda-d1-global-ops',
    title: 'Global Operations View',
    description: 'Global summary of AI operations across all Takeda regions — Americas, Europe, APAC, China',
    tags: ['takeda', 'global', 'operations'],
    widgets: [
      // Row 1 — KPI strip
      { id: 'td1-w1',  title: 'Total Tasks Today',   type: 'metric-card', queryConfig: { metricName: 'tak_total_tasks_today' },   layout: { x: 0, y: 0, w: 2, h: 2 } },
      { id: 'td1-w2',  title: 'Total Tokens Today',  type: 'metric-card', queryConfig: { metricName: 'tak_total_tokens_today' },  layout: { x: 2, y: 0, w: 2, h: 2 } },
      { id: 'td1-w3',  title: 'Total AI Cost Today', type: 'metric-card', queryConfig: { metricName: 'tak_total_ai_cost_today' }, layout: { x: 4, y: 0, w: 2, h: 2 } },
      { id: 'td1-w4',  title: 'Open Alerts',         type: 'metric-card', queryConfig: { metricName: 'tak_open_alerts' },         layout: { x: 6, y: 0, w: 3, h: 2 } },
      { id: 'td1-w5',  title: 'Platform Uptime',     type: 'metric-card', queryConfig: { metricName: 'tak_platform_uptime' },     layout: { x: 9, y: 0, w: 3, h: 2 } },
      // Row 2 — Regional instance cards
      { id: 'td1-w6',  title: 'Americas',            type: 'stat-list',   queryConfig: { metricName: 'tak_region_americas' },     layout: { x: 0, y: 2, w: 3, h: 5 } },
      { id: 'td1-w7',  title: 'Europe',              type: 'stat-list',   queryConfig: { metricName: 'tak_region_europe' },       layout: { x: 3, y: 2, w: 3, h: 5 } },
      { id: 'td1-w8',  title: 'Japan / APAC',        type: 'stat-list',   queryConfig: { metricName: 'tak_region_apac' },         layout: { x: 6, y: 2, w: 3, h: 5 } },
      { id: 'td1-w9',  title: 'China (Sovereign)',   type: 'stat-list',   queryConfig: { metricName: 'tak_region_china' },        layout: { x: 9, y: 2, w: 3, h: 5 } },
      // Row 3 — Alert feed
      { id: 'td1-w10', title: 'Global Alert Feed',   type: 'event-feed',  queryConfig: { metricName: 'tak_global_alerts' },       layout: { x: 0, y: 7, w: 12, h: 4 } },
      // Row 4 — Status panels
      { id: 'td1-w11', title: 'Connected Data Sources', type: 'stat-list', queryConfig: { metricName: 'tak_data_sources' },       layout: { x: 0, y: 11, w: 4, h: 4 } },
      { id: 'td1-w12', title: 'Governance Status',   type: 'stat-list',   queryConfig: { metricName: 'tak_governance' },          layout: { x: 4, y: 11, w: 4, h: 4 } },
      { id: 'td1-w13', title: 'Platform Health',     type: 'stat-list',   queryConfig: { metricName: 'tak_platform_health' },     layout: { x: 8, y: 11, w: 4, h: 4 } },
    ],
  },

  {
    id: 'takeda-d2-ai-ops',
    title: 'AI Operations',
    description: 'Agent performance, task outcomes, LLM economics and token budget across all Takeda AI agents',
    tags: ['takeda', 'agents', 'llm', 'cost'],
    widgets: [
      // Row 1 — Agent KPI strip
      { id: 'td2-w1',  title: 'Task Completion Rate',      type: 'metric-card', queryConfig: { metricName: 'tak_task_completion_rate' },      layout: { x: 0,  y: 0, w: 2, h: 2 } },
      { id: 'td2-w2',  title: 'Escalation Rate (HITL)',    type: 'metric-card', queryConfig: { metricName: 'tak_escalation_rate' },            layout: { x: 2,  y: 0, w: 2, h: 2 } },
      { id: 'td2-w3',  title: 'Avg Steps / Task',          type: 'metric-card', queryConfig: { metricName: 'tak_avg_steps_per_task' },         layout: { x: 4,  y: 0, w: 2, h: 2 } },
      { id: 'td2-w4',  title: 'Avg Task Duration',         type: 'metric-card', queryConfig: { metricName: 'tak_avg_task_duration' },          layout: { x: 6,  y: 0, w: 2, h: 2 } },
      { id: 'td2-w5',  title: 'Active Agents',             type: 'metric-card', queryConfig: { metricName: 'tak_active_agents' },              layout: { x: 8,  y: 0, w: 2, h: 2 } },
      { id: 'td2-w6',  title: 'Multi-Agent Interactions',  type: 'metric-card', queryConfig: { metricName: 'tak_multi_agent_interactions' },   layout: { x: 10, y: 0, w: 2, h: 2 } },
      // Row 2 — Task outcomes
      { id: 'td2-w7',  title: 'Task Outcomes',             type: 'donut-chart', queryConfig: { metricName: 'tak_task_outcomes' },              layout: { x: 0, y: 2, w: 4, h: 5 } },
      { id: 'td2-w8',  title: 'Agents by Task Volume',     type: 'bar-chart',   queryConfig: { metricName: 'tak_agents_by_task_volume' },      layout: { x: 4, y: 2, w: 8, h: 5 } },
      // Row 3 — LLM Economics KPI strip
      { id: 'td2-w9',  title: 'Tokens Today',              type: 'metric-card', queryConfig: { metricName: 'tak_tokens_today' },               layout: { x: 0, y: 7, w: 2, h: 2 } },
      { id: 'td2-w10', title: 'AI Cost Today',             type: 'metric-card', queryConfig: { metricName: 'tak_ai_cost_today' },              layout: { x: 2, y: 7, w: 3, h: 2 } },
      { id: 'td2-w11', title: 'Daily Budget Used',         type: 'metric-card', queryConfig: { metricName: 'tak_daily_budget_used' },          layout: { x: 5, y: 7, w: 2, h: 2 } },
      { id: 'td2-w12', title: 'Models in Use',             type: 'metric-card', queryConfig: { metricName: 'tak_models_in_use' },              layout: { x: 7, y: 7, w: 2, h: 2 } },
      { id: 'td2-w13', title: 'Projected EOD Cost',        type: 'metric-card', queryConfig: { metricName: 'tak_projected_eod_cost' },         layout: { x: 9, y: 7, w: 3, h: 2 } },
      // Row 4 — LLM charts
      { id: 'td2-w14', title: 'Token Burn Rate',           type: 'area-chart',  queryConfig: { metricName: 'tak_token_burn_rate' },            layout: { x: 0, y: 9, w: 6, h: 5 } },
      { id: 'td2-w15', title: 'Budget by Model',           type: 'progress-bar', queryConfig: { metricName: 'tak_budget_by_model' },           layout: { x: 6, y: 9, w: 6, h: 5 } },
    ],
  },

  {
    id: 'takeda-d5-security',
    title: 'Security Command',
    description: 'Enterprise IT security from Splunk SIEM combined with AI-specific threat signals from R.AI Control Plane',
    tags: ['takeda', 'security', 'splunk', 'ai-threats'],
    widgets: [
      // Row 1 — Splunk KPI strip
      { id: 'td5-w1',  title: 'Failed Auth Attempts',       type: 'metric-card', queryConfig: { metricName: 'tak_failed_auth_attempts' },      layout: { x: 0, y: 0, w: 2, h: 2 } },
      { id: 'td5-w2',  title: 'Privilege Escalations',      type: 'metric-card', queryConfig: { metricName: 'tak_priv_escalation_events' },    layout: { x: 2, y: 0, w: 3, h: 2 } },
      { id: 'td5-w3',  title: 'Network Intrusion Alerts',   type: 'metric-card', queryConfig: { metricName: 'tak_network_intrusion_alerts' },  layout: { x: 5, y: 0, w: 2, h: 2 } },
      { id: 'td5-w4',  title: 'DLP Signals',                type: 'metric-card', queryConfig: { metricName: 'tak_data_exfil_signals' },        layout: { x: 7, y: 0, w: 2, h: 2 } },
      { id: 'td5-w5',  title: 'Patch Compliance',           type: 'metric-card', queryConfig: { metricName: 'tak_patch_compliance' },          layout: { x: 9, y: 0, w: 3, h: 2 } },
      // Row 2 — SIEM charts
      { id: 'td5-w6',  title: 'Security Events Timeline',   type: 'line-chart',  queryConfig: { metricName: 'tak_security_events_timeline' }, dataSource: { type: 'splunk', name: 'Splunk SIEM' }, layout: { x: 0, y: 2, w: 6, h: 5 } },
      { id: 'td5-w7',  title: 'Recent High-Priority Events', type: 'event-feed', queryConfig: { metricName: 'tak_siem_events' },                dataSource: { type: 'splunk', name: 'Splunk SIEM' }, layout: { x: 6, y: 2, w: 6, h: 5 } },
      // Row 3 — AI Threat KPI strip
      { id: 'td5-w8',  title: 'Prompt Injection Attempts',  type: 'metric-card', queryConfig: { metricName: 'tak_prompt_injection_attempts' }, layout: { x: 0,  y: 7, w: 2, h: 2 } },
      { id: 'td5-w9',  title: 'Model Abuse Patterns',       type: 'metric-card', queryConfig: { metricName: 'tak_model_abuse_patterns' },      layout: { x: 2,  y: 7, w: 2, h: 2 } },
      { id: 'td5-w10', title: 'Jailbreak Attempt Rate',     type: 'metric-card', queryConfig: { metricName: 'tak_jailbreak_attempt_rate' },    layout: { x: 4,  y: 7, w: 2, h: 2 } },
      { id: 'td5-w11', title: 'PII in Prompts',             type: 'metric-card', queryConfig: { metricName: 'tak_pii_in_prompts' },            layout: { x: 6,  y: 7, w: 2, h: 2 } },
      { id: 'td5-w12', title: 'Safety Filter Triggers',     type: 'metric-card', queryConfig: { metricName: 'tak_safety_filter_triggers' },    layout: { x: 8,  y: 7, w: 2, h: 2 } },
      { id: 'td5-w13', title: 'Harmful Output Count',       type: 'metric-card', queryConfig: { metricName: 'tak_harmful_output_count' },      layout: { x: 10, y: 7, w: 2, h: 2 } },
      // Row 4 — AI threat details
      { id: 'td5-w14', title: 'AI Threat Event Log',        type: 'event-feed',  queryConfig: { metricName: 'tak_ai_threat_events' },          layout: { x: 0, y: 9, w: 6, h: 5 } },
      { id: 'td5-w15', title: 'Splunk SIEM Status',         type: 'stat-list',   queryConfig: { metricName: 'tak_siem_connection_status' },    layout: { x: 6, y: 9, w: 6, h: 5 } },
    ],
  },

  {
    id: 'takeda-d9-service-ops',
    title: 'Service Operations',
    description: 'ServiceNow incident management — MTTR, SLA compliance, and AI resolution rates across Takeda service towers',
    tags: ['takeda', 'servicenow', 'incidents', 'sla'],
    widgets: [
      // Row 1 — Incident KPI strip
      { id: 'td9-w1',  title: 'Open P1 Incidents',    type: 'metric-card',    queryConfig: { metricName: 'tak_open_p1_incidents' },    layout: { x: 0,  y: 0, w: 2, h: 2 } },
      { id: 'td9-w2',  title: 'Open P2 Incidents',    type: 'metric-card',    queryConfig: { metricName: 'tak_open_p2_incidents' },    layout: { x: 2,  y: 0, w: 2, h: 2 } },
      { id: 'td9-w3',  title: 'MTTR Blended 30d',     type: 'metric-card',    queryConfig: { metricName: 'tak_mttr_blended' },         layout: { x: 4,  y: 0, w: 2, h: 2 } },
      { id: 'td9-w4',  title: 'SLA Breaches 30d',     type: 'metric-card',    queryConfig: { metricName: 'tak_sla_breaches' },         layout: { x: 6,  y: 0, w: 2, h: 2 } },
      { id: 'td9-w5',  title: 'AI-Resolved Rate',     type: 'metric-card',    queryConfig: { metricName: 'tak_ai_resolved_pct' },      layout: { x: 8,  y: 0, w: 2, h: 2 } },
      { id: 'td9-w6',  title: 'GxP Incidents Open',   type: 'metric-card',    queryConfig: { metricName: 'tak_gxp_incidents_open' },   layout: { x: 10, y: 0, w: 2, h: 2 } },
      // Row 2 — Incident analysis
      { id: 'td9-w7',  title: 'Incident Heatmap',     type: 'heatmap',        queryConfig: { metricName: 'tak_incident_heatmap' },     layout: { x: 0, y: 2, w: 7, h: 6 } },
      { id: 'td9-w8',  title: 'MTTR vs Baseline',     type: 'comparison-bar', queryConfig: { metricName: 'tak_mttr_vs_baseline' },     layout: { x: 7, y: 2, w: 5, h: 3 } },
      { id: 'td9-w9',  title: 'AI vs Human Resolution', type: 'donut-chart',  queryConfig: { metricName: 'tak_ai_vs_human_resolution' }, layout: { x: 7, y: 5, w: 5, h: 3 } },
      // Row 3 — SLA at risk
      { id: 'td9-w10', title: 'SLA At-Risk Incidents', type: 'event-feed',    queryConfig: { metricName: 'tak_sla_at_risk' }, dataSource: { type: 'servicenow', name: 'ServiceNow' }, layout: { x: 0, y: 8, w: 12, h: 4 } },
    ],
  },

  {
    id: 'takeda-d10-business-outcomes',
    title: 'Business Outcomes',
    description: 'Executive view of business outcomes — FTE savings, MTTR improvement, SLA adherence, and AI ROI for Takeda',
    tags: ['takeda', 'roi', 'business', 'outcomes'],
    widgets: [
      // Row 1 — Business KPI strip
      { id: 'td10-w1', title: 'FTE Hours Saved (MTD)',          type: 'metric-card',    queryConfig: { metricName: 'tak_fte_hours_saved' },            layout: { x: 0, y: 0, w: 3, h: 2 } },
      { id: 'td10-w2', title: 'Transactions Automated (MTD)',   type: 'metric-card',    queryConfig: { metricName: 'tak_transactions_automated' },      layout: { x: 3, y: 0, w: 3, h: 2 } },
      { id: 'td10-w3', title: 'SLA Adherence (MTD)',            type: 'metric-card',    queryConfig: { metricName: 'tak_sla_adherence_mtd' },           layout: { x: 6, y: 0, w: 3, h: 2 } },
      { id: 'td10-w4', title: 'AI ROI Indicator',               type: 'metric-card',    queryConfig: { metricName: 'tak_ai_roi_indicator' },            layout: { x: 9, y: 0, w: 3, h: 2 } },
      // Row 2 — Outcome charts
      { id: 'td10-w5', title: 'MTTR Improvement vs Baseline',   type: 'comparison-bar', queryConfig: { metricName: 'tak_mttr_improvement' }, dataSource: { type: 'servicenow', name: 'ServiceNow' }, layout: { x: 0, y: 2, w: 6, h: 5 } },
      { id: 'td10-w6', title: 'Adoption & Economics',           type: 'stat-list',      queryConfig: { metricName: 'tak_adoption_economics' },          layout: { x: 6, y: 2, w: 6, h: 5 } },
    ],
  },
];

export function getDashboardById(id: string): Dashboard | undefined {
  return MOCK_DASHBOARDS.find((d) => d.id === id);
}
