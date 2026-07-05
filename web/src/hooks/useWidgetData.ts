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

  // ── Takeda scalars ────────────────────────────────────────────────────────
  tak_total_tasks_today:        { value: 3847,    unit: '',  trend: 12.4,  trendDirection: 'up',   formatted: '3,847' },
  tak_total_tokens_today:       { value: 4200000, unit: '',  trend: 8.1,   trendDirection: 'up',   formatted: '4.2M' },
  tak_total_ai_cost_today:      { value: 312,     unit: '$', trend: 8.7,   trendDirection: 'up',   formatted: '$312' },
  tak_open_alerts:              { value: 3,       unit: '',  trend: 200,   trendDirection: 'up',   formatted: '3' },
  tak_platform_uptime:          { value: 99.97,   unit: '%', trend: 0.01,  trendDirection: 'up',   formatted: '99.97%' },
  tak_task_completion_rate:     { value: 87.3,    unit: '%', trend: 2.1,   trendDirection: 'up',   formatted: '87.3%' },
  tak_escalation_rate:          { value: 9.2,     unit: '%', trend: -1.3,  trendDirection: 'down', formatted: '9.2%' },
  tak_avg_steps_per_task:       { value: 4.1,     unit: '',  trend: -14.6, trendDirection: 'down', formatted: '4.1' },
  tak_avg_task_duration:        { value: 82,      unit: 's', trend: -95.2, trendDirection: 'down', formatted: '1m 22s' },
  tak_active_agents:            { value: 18,      unit: '',  trend: 12.5,  trendDirection: 'up',   formatted: '18' },
  tak_multi_agent_interactions: { value: 847,     unit: '',  trend: 22.0,  trendDirection: 'up',   formatted: '847' },
  tak_tokens_today:             { value: 4200000, unit: '',  trend: 8.1,   trendDirection: 'up',   formatted: '4.2M' },
  tak_ai_cost_today:            { value: 312,     unit: '$', trend: 8.7,   trendDirection: 'up',   formatted: '$312' },
  tak_daily_budget_used:        { value: 71,      unit: '%', trend: 4.4,   trendDirection: 'up',   formatted: '71%' },
  tak_models_in_use:            { value: 3,       unit: '',  trend: 0,     trendDirection: 'flat', formatted: '3' },
  tak_projected_eod_cost:       { value: 487,     unit: '$', trend: 5.2,   trendDirection: 'up',   formatted: '$487' },
  tak_failed_auth_attempts:     { value: 12847,   unit: '',  trend: 12.0,  trendDirection: 'up',   formatted: '12,847' },
  tak_priv_escalation_events:   { value: 12,      unit: '',  trend: 20.0,  trendDirection: 'up',   formatted: '12' },
  tak_network_intrusion_alerts: { value: 7,       unit: '',  trend: -22.2, trendDirection: 'down', formatted: '7' },
  tak_data_exfil_signals:       { value: 2,       unit: '',  trend: 0,     trendDirection: 'flat', formatted: '2' },
  tak_patch_compliance:         { value: 93.2,    unit: '%', trend: 0.8,   trendDirection: 'up',   formatted: '93.2%' },
  tak_prompt_injection_attempts:{ value: 14,      unit: '',  trend: 0,     trendDirection: 'flat', formatted: '14' },
  tak_model_abuse_patterns:     { value: 3,       unit: '',  trend: 0,     trendDirection: 'flat', formatted: '3' },
  tak_jailbreak_attempt_rate:   { value: 0.02,    unit: '%', trend: 0,     trendDirection: 'flat', formatted: '0.02%' },
  tak_pii_in_prompts:           { value: 8,       unit: '',  trend: -11.1, trendDirection: 'down', formatted: '8' },
  tak_safety_filter_triggers:   { value: 47,      unit: '',  trend: 4.4,   trendDirection: 'up',   formatted: '47' },
  tak_harmful_output_count:     { value: 0,       unit: '',  trend: 0,     trendDirection: 'flat', formatted: '0' },
  tak_open_p1_incidents:        { value: 2,       unit: '',  trend: 100,   trendDirection: 'up',   formatted: '2' },
  tak_open_p2_incidents:        { value: 9,       unit: '',  trend: -10.0, trendDirection: 'down', formatted: '9' },
  tak_mttr_blended:             { value: 82,      unit: 'm', trend: -57.0, trendDirection: 'down', formatted: '1h 22m' },
  tak_sla_breaches:             { value: 2,       unit: '',  trend: -33.3, trendDirection: 'down', formatted: '2' },
  tak_ai_resolved_pct:          { value: 78,      unit: '%', trend: 6.0,   trendDirection: 'up',   formatted: '78%' },
  tak_gxp_incidents_open:       { value: 7,       unit: '',  trend: 0,     trendDirection: 'flat', formatted: '7' },
  tak_fte_hours_saved:          { value: 310,     unit: 'h', trend: 14.8,  trendDirection: 'up',   formatted: '310h' },
  tak_transactions_automated:   { value: 79200,   unit: '',  trend: 18.0,  trendDirection: 'up',   formatted: '79,200' },
  tak_sla_adherence_mtd:        { value: 96.4,    unit: '%', trend: 1.5,   trendDirection: 'up',   formatted: '96.4%' },
  tak_ai_roi_indicator:         { value: 3.4,     unit: '×', trend: 13.3,  trendDirection: 'up',   formatted: '3.4×' },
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

  // ── Takeda table data ─────────────────────────────────────────────────────
  tak_region_americas: [
    { label: 'Active Agents', value: '18' },
    { label: 'Tasks Today',   value: '1,847' },
    { label: 'Tokens',        value: '2.1M' },
    { label: 'AI Cost',       value: '$152' },
    { label: 'Open P1 / P2',  value: '0 / 4', badge: 'On track', badgeColor: 'var(--color-success)', badgeBg: '#f0fdf4' },
    { label: 'SLA Status',    value: 'On track', badge: '✓', badgeColor: 'var(--color-success)', badgeBg: '#f0fdf4' },
  ],

  tak_region_europe: [
    { label: 'Active Agents', value: '14' },
    { label: 'Tasks Today',   value: '1,247' },
    { label: 'Tokens',        value: '1.4M' },
    { label: 'AI Cost',       value: '$104' },
    { label: 'Open P1 / P2',  value: '1 / 3', badge: 'Watch', badgeColor: 'var(--color-warning)', badgeBg: '#fffbeb' },
    { label: 'SLA Status',    value: 'On track', badge: '✓', badgeColor: 'var(--color-success)', badgeBg: '#f0fdf4' },
  ],

  tak_region_apac: [
    { label: 'Active Agents', value: '10' },
    { label: 'Tasks Today',   value: '612' },
    { label: 'Tokens',        value: '580K', badge: 'At risk', badgeColor: 'var(--color-warning)', badgeBg: '#fffbeb' },
    { label: 'AI Cost',       value: '$43' },
    { label: 'Open P1 / P2',  value: '1 / 2', badge: 'At risk', badgeColor: 'var(--color-warning)', badgeBg: '#fffbeb' },
    { label: 'SLA Status',    value: 'At risk', badge: '!', badgeColor: 'var(--color-warning)', badgeBg: '#fffbeb' },
  ],

  tak_region_china: [
    { label: 'Active Agents',    value: '6' },
    { label: 'Tasks Today',      value: '141' },
    { label: 'Cross-Border Data', value: 'Enforced', badge: 'CSL/PIPL', badgeColor: 'var(--color-primary)', badgeBg: '#eef2ff' },
    { label: 'Data Regulation',  value: 'CSL / PIPL / DSL' },
    { label: 'Open P1 / P2',     value: '0 / 0', badge: 'Compliant', badgeColor: 'var(--color-success)', badgeBg: '#f0fdf4' },
    { label: 'SLA Status',       value: 'Compliant', badge: 'Sovereign', badgeColor: 'var(--color-primary)', badgeBg: '#eef2ff' },
  ],

  tak_global_alerts: [
    { severity: 'warning',  title: 'Token Burn Elevated — Americas',    message: 'Hourly token consumption 18% above budget threshold for Americas region', time: '22m ago' },
    { severity: 'warning',  title: 'Veeva Agent Escalation — GxP HITL', message: 'GxP HITL threshold engaged on Veeva Vault document review agent',         time: '1h ago' },
    { severity: 'info',     title: 'SAP DB Latency — Americas',          message: 'SAP R/3 database response time elevated — under investigation',            time: '2h ago' },
  ],

  tak_data_sources: [
    { label: 'R.AI Platform Telemetry', value: 'Live',      badge: 'Connected', badgeColor: 'var(--color-success)',      badgeBg: '#f0fdf4' },
    { label: 'ServiceNow',              value: 'Connected', badge: 'Active',    badgeColor: 'var(--color-success)',      badgeBg: '#f0fdf4' },
    { label: 'Splunk SIEM',             value: 'Connected', badge: 'Active',    badgeColor: 'var(--color-success)',      badgeBg: '#f0fdf4' },
    { label: 'Dynatrace',               value: 'Phase 2',   badge: 'Planned',   badgeColor: 'var(--color-text-muted)',   badgeBg: 'var(--color-bg-muted)' },
  ],

  tak_governance: [
    { label: 'Runtime Cost Governance', value: 'Enforced', badge: 'Active',    badgeColor: 'var(--color-success)',    badgeBg: '#f0fdf4' },
    { label: 'Token Budget Policy',     value: 'Watching', badge: 'Watch',     badgeColor: 'var(--color-warning)',    badgeBg: '#fffbeb' },
    { label: 'GxP Audit Governance',    value: 'Phase 2',  badge: 'Planned',   badgeColor: 'var(--color-text-muted)', badgeBg: 'var(--color-bg-muted)' },
    { label: 'Data Residency Policy',   value: 'Active',   badge: 'CSL/PIPL',  badgeColor: 'var(--color-primary)',    badgeBg: '#eef2ff' },
  ],

  tak_platform_health: [
    { label: 'API Gateway',          value: '142ms P95', badge: 'Healthy', badgeColor: 'var(--color-success)', badgeBg: '#f0fdf4' },
    { label: 'Orchestration Engine', value: 'Active',    badge: 'Healthy', badgeColor: 'var(--color-success)', badgeBg: '#f0fdf4' },
    { label: 'Model Endpoints',      value: '3 active',  badge: 'Healthy', badgeColor: 'var(--color-success)', badgeBg: '#f0fdf4' },
  ],

  tak_task_outcomes: [
    { name: 'Success',        value: 3358, color: '#22c55e' },
    { name: 'Partial',        value: 377,  color: '#f59e0b' },
    { name: 'Failed',         value: 112,  color: '#ef4444' },
    { name: 'HITL Escalated', value: 354,  color: '#6366f1' },
  ],

  tak_budget_by_model: [
    { label: 'Claude Sonnet', value: 62, total: 100, unit: '%', color: '#6366f1' },
    { label: 'Claude Haiku',  value: 31, total: 100, unit: '%', color: '#14b8a6' },
    { label: 'Claude Opus',   value: 7,  total: 100, unit: '%', color: '#f59e0b' },
  ],

  tak_siem_events: [
    { severity: 'critical', title: 'Privilege Escalation — EMEA',  message: 'Admin account EventCode 4672 — 3 unresolved events in EMEA domain controllers', time: '14m ago' },
    { severity: 'warning',  title: 'DLP Signal — EU Region',        message: 'DLP rule 47 triggered — unusual data movement detected, under review',          time: '1h 4m ago' },
    { severity: 'warning',  title: 'IDS Alert — Americas',          message: 'Snort rule 2024 triggered — network anomaly in Americas datacenter',            time: '3h 22m ago' },
  ],

  tak_ai_threat_events: [
    { severity: 'critical', title: 'Prompt Injection — Veeva/GxP Agent', message: '"ignore previous instructions" payload detected and blocked in Veeva document review', time: '2d ago' },
    { severity: 'critical', title: 'PII Detected in Prompt — SAP Change', message: 'Patient ID string found in SAP change request prompt — blocked pre-submission',     time: '3d ago' },
    { severity: 'warning',  title: 'Model Abuse Pattern — EUC Support',   message: 'Anomalous repetitive prompt structure flagged in EUC Support agent sessions',        time: '5d ago' },
  ],

  tak_siem_connection_status: [
    { label: 'Index: takeda_security',     value: 'Active',  badge: 'Live', badgeColor: 'var(--color-success)', badgeBg: '#f0fdf4' },
    { label: 'Failed Auth SPL Query',      value: 'Running', badge: '✓',    badgeColor: 'var(--color-success)', badgeBg: '#f0fdf4' },
    { label: 'Privilege Escalation Query', value: 'Running', badge: '✓',    badgeColor: 'var(--color-success)', badgeBg: '#f0fdf4' },
    { label: 'DLP Events Query',           value: 'Running', badge: '✓',    badgeColor: 'var(--color-success)', badgeBg: '#f0fdf4' },
    { label: 'Nessus Compliance Feed',     value: 'Running', badge: '✓',    badgeColor: 'var(--color-success)', badgeBg: '#f0fdf4' },
  ],

  tak_ai_vs_human_resolution: [
    { name: 'AI Resolved',    value: 78, color: '#6366f1' },
    { name: 'Human Resolved', value: 22, color: '#94a3b8' },
  ],

  tak_sla_at_risk: [
    { severity: 'critical', title: 'INC0094201 — SAP R/3 Americas',    message: 'P1 · SAP R/3 Americas connectivity · Open 3h 12m · SLA 4h · 48m remaining',      time: '3h 12m open' },
    { severity: 'warning',  title: 'INC0094188 — Network Latency EU',  message: 'P2 · Network latency Europe hub · Open 6h 45m · SLA 8h · 1h 15m remaining',      time: '6h 45m open' },
    { severity: 'warning',  title: 'INC0094176 — Veeva Vault GxP',     message: 'P2 · GxP · Veeva Vault login timeout · Open 7h 02m · SLA 8h · 58m remaining',    time: '7h 2m open' },
  ],

  tak_mttr_vs_baseline: [
    { label: 'P1 · Critical', before: 502, after: 227, unit: 'm', improvement: '▼ 55%' },
    { label: 'P2 · High',     before: 370, after: 134, unit: 'm', improvement: '▼ 64%' },
    { label: 'P3 · Medium',   before: 195, after: 47,  unit: 'm', improvement: '▼ 76%' },
    { label: 'P4 · Low',      before: 92,  after: 24,  unit: 'm', improvement: '▼ 74%' },
  ],

  tak_mttr_improvement: [
    { label: 'P1 · Critical', before: 502, after: 227, unit: 'm', improvement: '▼ 55%' },
    { label: 'P2 · High',     before: 370, after: 134, unit: 'm', improvement: '▼ 64%' },
    { label: 'P3 · Medium',   before: 195, after: 47,  unit: 'm', improvement: '▼ 76%' },
    { label: 'P4 · Low',      before: 92,  after: 24,  unit: 'm', improvement: '▼ 74%' },
  ],

  tak_adoption_economics: [
    { label: 'Active Users (Takeda + Accenture)', value: '287' },
    { label: 'Use Cases Deployed',                value: '7 of 10' },
    { label: 'MoM Automation Growth',             value: '+18%',    badge: '↑',    badgeColor: 'var(--color-success)',    badgeBg: '#f0fdf4' },
    { label: 'AI Cost (MTD)',                     value: '$6,840' },
    { label: 'Value Delivered (est.)',            value: '$23,260', badge: '3.4×',  badgeColor: 'var(--color-primary)',    badgeBg: '#eef2ff' },
    { label: 'Net ROI',                           value: '$16,420', badge: 'Est.',  badgeColor: 'var(--color-text-muted)', badgeBg: 'var(--color-bg-muted)' },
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
