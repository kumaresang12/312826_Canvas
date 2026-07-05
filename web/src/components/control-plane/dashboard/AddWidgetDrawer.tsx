import React, { useState } from 'react';
import {
  RiAlertLine,
  RiArrowLeftLine,
  RiArrowRightLine,
  RiBarChart2Line,
  RiBarChartGroupedLine,
  RiBarChartHorizontalLine,
  RiCheckLine,
  RiCloseLine,
  RiCpuLine,
  RiDashboardLine,
  RiDonutChartLine,
  RiFlashlightLine,
  RiLineChartLine,
  RiListCheck2,
  RiLoader4Line,
  RiNewspaperLine,
  RiServerLine,
  RiTable2,
  RiTempHotLine,
} from 'react-icons/ri';

import type { DataSourceType, WidgetDataSource, WidgetType } from '../../../types/controlPlane';

// ─── Domain catalogue ─────────────────────────────────────────────────────────

interface Domain {
  id: string;
  label: string;
  description: string;
  icon: React.ReactNode;
  color: string; // CSS var
}

const DOMAINS: Domain[] = [
  {
    id: 'cost',
    label: 'Cost & Usage',
    description: 'Spending, token consumption, model costs',
    icon: <RiBarChartGroupedLine size={20} />,
    color: 'var(--color-warning)',
  },
  {
    id: 'agents',
    label: 'Agents',
    description: 'Agent health, runs, success rates, HITL',
    icon: <RiFlashlightLine size={20} />,
    color: 'var(--color-primary)',
  },
  {
    id: 'observability',
    label: 'Observability',
    description: 'Traces, latency, errors, throughput',
    icon: <RiCpuLine size={20} />,
    color: 'var(--color-info)',
  },
  {
    id: 'llm',
    label: 'AI / LLM',
    description: 'Token usage, prompt stats, model distribution',
    icon: <RiDashboardLine size={20} />,
    color: 'var(--color-success)',
  },
  {
    id: 'infrastructure',
    label: 'Infrastructure',
    description: 'CPU, GPU, memory, containers, network',
    icon: <RiServerLine size={20} />,
    color: 'var(--color-text-secondary)',
  },
  {
    id: 'application',
    label: 'Application',
    description: 'API latency, request rates, SLAs, uptime',
    icon: <RiAlertLine size={20} />,
    color: 'var(--color-danger)',
  },
];

// ─── Metric catalogue (per domain) ───────────────────────────────────────────

interface MetricDef {
  id: string;
  label: string;
  description: string;
  defaultDimension: string;
}

const METRICS_BY_DOMAIN: Record<string, MetricDef[]> = {
  agents: [
    { id: 'agent_runs_24h',       label: 'Agent Runs',          description: 'Total agent executions in the selected window',  defaultDimension: 'time' },
    { id: 'agent_success_rate',   label: 'Success Rate',         description: 'Percentage of successful agent completions',      defaultDimension: 'time' },
    { id: 'hitl_pending',         label: 'HITL Pending',         description: 'Human-in-the-loop approvals waiting',             defaultDimension: 'agent' },
    { id: 'avg_run_duration',     label: 'Avg Run Duration',     description: 'Mean agent execution time',                       defaultDimension: 'time' },
    { id: 'agent_run_duration',   label: 'Run Duration Trend',   description: 'Run time over the time window',                   defaultDimension: 'time' },
    { id: 'agent_task_outcomes',  label: 'Task Outcomes',        description: 'Success / partial / failed / escalated breakdown', defaultDimension: 'breakdown' },
    { id: 'recent_agent_events',  label: 'Agent Activity Feed',  description: 'Recent agent events, failures, and escalations',  defaultDimension: 'none' },
    { id: 'mttr_comparison',      label: 'MTTR Improvement',     description: 'Resolution time before vs after AI automation',   defaultDimension: 'breakdown' },
  ],
  observability: [
    { id: 'avg_latency_p95',      label: 'Latency p95',          description: '95th percentile end-to-end latency',              defaultDimension: 'time' },
    { id: 'llm_errors_over_time', label: 'Error Rate',            description: 'LLM call failures over time',                     defaultDimension: 'time' },
    { id: 'active_alerts',        label: 'Active Alerts',         description: 'Currently firing alerts feed',                    defaultDimension: 'none' },
    { id: 'slos',                 label: 'SLO Tracker',           description: 'Service level objective compliance',               defaultDimension: 'none' },
    { id: 'platform_health',      label: 'Platform Health',       description: 'Health status of all platform components',         defaultDimension: 'none' },
    { id: 'security_events',      label: 'Security Event Feed',   description: 'AI threat signals and security events',            defaultDimension: 'none' },
  ],
  llm: [
    { id: 'total_llm_requests',   label: 'LLM Request Count',    description: 'Total LLM API calls',                             defaultDimension: 'time' },
    { id: 'total_tokens',         label: 'Total Tokens',          description: 'Sum of all tokens consumed',                      defaultDimension: 'time' },
    { id: 'llm_requests_over_time', label: 'Requests Over Time',  description: 'LLM call volume trend',                          defaultDimension: 'time' },
    { id: 'token_usage_by_model', label: 'Token Usage by Model',  description: 'Token breakdown per model',                       defaultDimension: 'breakdown' },
    { id: 'token_budget_usage',   label: 'Token Budget Usage',    description: 'Current token spend vs daily budget',             defaultDimension: 'none' },
    { id: 'token_budget_by_agent', label: 'Budget by Agent',      description: 'Token budget consumed per agent',                 defaultDimension: 'breakdown' },
  ],
  cost: [
    { id: 'total_cost',             label: 'Total Cost',          description: 'Cumulative spend across all agents & models',     defaultDimension: 'time' },
    { id: 'cost_over_time',         label: 'Cost Trend',          description: 'Daily spend trend over the selected period',      defaultDimension: 'time' },
    { id: 'mtd_cost',               label: 'Month-to-Date Cost',  description: 'Spend accumulated this calendar month',           defaultDimension: 'time' },
    { id: 'projected_month_end',    label: 'Projected Month-End', description: 'Forecasted spend at end of month',                defaultDimension: 'time' },
    { id: 'cost_per_1k_tokens',     label: 'Cost per 1K Tokens',  description: 'Average token cost across models',                defaultDimension: 'model' },
    { id: 'top_agents_by_cost',     label: 'Top Agents by Cost',  description: 'Cost ranked by agent name',                       defaultDimension: 'agent' },
    { id: 'daily_cost_vs_budget',   label: 'Daily Cost vs Budget', description: 'AI spend progress against daily budget limit',   defaultDimension: 'none' },
    { id: 'cost_per_task_trend',    label: 'Cost per Task Trend',  description: 'Cost efficiency improvement over time',           defaultDimension: 'breakdown' },
    { id: 'adoption_economics',     label: 'Adoption & ROI',       description: 'Active users, use cases, cost vs value metrics', defaultDimension: 'none' },
  ],
  infrastructure: [
    { id: 'avg_latency_p95',      label: 'API Latency',           description: 'Service response time',                           defaultDimension: 'time' },
    { id: 'platform_health',      label: 'Platform Health',        description: 'Status of all infrastructure components',         defaultDimension: 'none' },
  ],
  application: [
    { id: 'total_llm_requests',   label: 'Request Rate',           description: 'Inbound API calls per interval',                  defaultDimension: 'time' },
    { id: 'llm_errors_over_time', label: 'Error Rate',              description: 'Application-level error percentage',              defaultDimension: 'time' },
    { id: 'slos',                 label: 'SLA / SLO Tracker',       description: 'Uptime and compliance targets',                   defaultDimension: 'none' },
  ],
};

// ─── Dimension catalogue ──────────────────────────────────────────────────────

interface DimensionDef {
  id: string;
  label: string;
  description: string;
}

const DIMENSIONS: DimensionDef[] = [
  { id: 'time',        label: 'Time',              description: 'Trend over the selected time range' },
  { id: 'agent',       label: 'Agent',             description: 'Break down per agent name' },
  { id: 'model',       label: 'Model',             description: 'Break down per LLM model' },
  { id: 'region',      label: 'Region',            description: 'Break down per deployment region' },
  { id: 'environment', label: 'Environment',       description: 'Prod / staging / dev split' },
  { id: 'breakdown',   label: 'Breakdown / Share', description: 'Show proportional breakdown as donut, list, or comparison' },
  { id: 'none',        label: 'None (Single Value)', description: 'Show as a single aggregated metric' },
];

// ─── Auto-viz recommendation ──────────────────────────────────────────────────

interface VizRec {
  type: WidgetType;
  label: string;
  reason: string;
  icon: React.ReactNode;
  defaultW: number;
  defaultH: number;
}

function recommendViz(metricId: string, dimensionId: string): VizRec {
  // ── Metric-specific overrides ──────────────────────────────────────────────
  if (metricId === 'active_alerts') {
    return { type: 'alert-list',      label: 'Alert List',       reason: 'Best for live alert feeds',                            icon: <RiAlertLine size={18} />,              defaultW: 6, defaultH: 4 };
  }
  if (metricId === 'slos') {
    return { type: 'slo-tracker',     label: 'SLO Tracker',      reason: 'Designed for SLO compliance + error budget',           icon: <RiDonutChartLine size={18} />,         defaultW: 6, defaultH: 4 };
  }
  if (metricId === 'top_agents_by_cost') {
    return { type: 'data-table',      label: 'Data Table',       reason: 'Ranked list is best shown as a table',                 icon: <RiTable2 size={18} />,                 defaultW: 6, defaultH: 4 };
  }
  if (metricId === 'agent_task_outcomes' || metricId === 'token_usage_by_model') {
    return { type: 'donut-chart',     label: 'Donut Chart',      reason: 'Proportional breakdown is clearest as a donut chart',  icon: <RiDonutChartLine size={18} />,         defaultW: 4, defaultH: 3 };
  }
  if (metricId === 'platform_health' || metricId === 'adoption_economics') {
    return { type: 'stat-list',       label: 'Stat List',        reason: 'Key/value status pairs are best shown as a list',      icon: <RiListCheck2 size={18} />,             defaultW: 4, defaultH: 4 };
  }
  if (metricId === 'security_events' || metricId === 'recent_agent_events') {
    return { type: 'event-feed',      label: 'Event Feed',       reason: 'Timestamped events are clearest as a feed',            icon: <RiNewspaperLine size={18} />,          defaultW: 6, defaultH: 4 };
  }
  if (metricId === 'token_budget_usage' || metricId === 'daily_cost_vs_budget') {
    return { type: 'progress-bar',    label: 'Progress Bar',     reason: 'Budget consumed vs limit is clearest as a progress bar', icon: <RiLoader4Line size={18} />,          defaultW: 4, defaultH: 2 };
  }
  if (metricId === 'token_budget_by_agent') {
    return { type: 'progress-bar',    label: 'Progress Bar',     reason: 'Multi-row budget breakdown shown as stacked progress',  icon: <RiLoader4Line size={18} />,            defaultW: 6, defaultH: 3 };
  }
  if (metricId === 'mttr_comparison' || metricId === 'cost_per_task_trend') {
    return { type: 'comparison-bar',  label: 'Comparison Bar',   reason: 'Before/after improvement is clearest as paired bars',  icon: <RiBarChartHorizontalLine size={18} />, defaultW: 6, defaultH: 4 };
  }

  // ── Dimension-based fallbacks ──────────────────────────────────────────────
  if (dimensionId === 'none') {
    return { type: 'metric-card',     label: 'Metric Card',      reason: 'Single KPI value with trend indicator',                icon: <RiDashboardLine size={18} />,          defaultW: 3, defaultH: 2 };
  }
  if (dimensionId === 'breakdown') {
    return { type: 'donut-chart',     label: 'Donut Chart',      reason: 'Proportional breakdown is clearest as a donut chart',  icon: <RiDonutChartLine size={18} />,         defaultW: 4, defaultH: 3 };
  }
  if (dimensionId === 'time') {
    if (metricId.includes('cost') || metricId.includes('token')) {
      return { type: 'area-chart',    label: 'Area Chart',       reason: 'Area chart shows cumulative trends clearly',           icon: <RiBarChart2Line size={18} />,          defaultW: 6, defaultH: 3 };
    }
    return { type: 'line-chart',      label: 'Line Chart',       reason: 'Time series is best shown as a line chart',            icon: <RiLineChartLine size={18} />,          defaultW: 6, defaultH: 3 };
  }
  if (dimensionId === 'agent' || dimensionId === 'model' || dimensionId === 'environment') {
    return { type: 'bar-chart',       label: 'Bar Chart',        reason: 'Category comparison is clearest as a bar chart',      icon: <RiBarChartGroupedLine size={18} />,    defaultW: 6, defaultH: 3 };
  }
  if (dimensionId === 'region') {
    return { type: 'heatmap',         label: 'Heatmap',          reason: 'Heatmap shows density distribution across regions',    icon: <RiTempHotLine size={18} />,            defaultW: 6, defaultH: 3 };
  }

  return { type: 'line-chart',        label: 'Line Chart',       reason: 'Default recommendation for time-series data',         icon: <RiLineChartLine size={18} />,          defaultW: 6, defaultH: 3 };
}

// ─── Step indicator ───────────────────────────────────────────────────────────

function StepIndicator({ current, total }: { current: number; total: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
      {Array.from({ length: total }).map((_, i) => (
        <div
          key={i}
          style={{
            height: 4,
            width: i < current ? 24 : i === current - 1 ? 24 : 16,
            borderRadius: 'var(--radius-full)',
            background: i < current ? 'var(--color-primary)' : 'var(--color-border-default)',
            transition: 'width var(--transition-base), background var(--transition-base)',
          }}
        />
      ))}
      <span style={{ marginLeft: 6, fontSize: 'var(--font-size-sidebar-section)', color: 'var(--color-text-muted)', whiteSpace: 'nowrap' }}>
        Step {current} of {total}
      </span>
    </div>
  );
}

// ─── Props & state ────────────────────────────────────────────────────────────

// ─── Data source options ──────────────────────────────────────────────────────

const DATA_SOURCE_OPTIONS: { type: DataSourceType; label: string }[] = [
  { type: 'rai',        label: 'RAI Platform' },
  { type: 'prometheus', label: 'Prometheus' },
  { type: 'splunk',     label: 'Splunk' },
  { type: 'servicenow', label: 'ServiceNow' },
  { type: 'datadog',    label: 'Datadog' },
  { type: 'custom',     label: 'Custom' },
];

interface AddWidgetDrawerProps {
  onAdd: (config: {
    title: string;
    type: WidgetType;
    metricName: string;
    defaultW: number;
    defaultH: number;
    dataSource?: WidgetDataSource;
  }) => void;
  onClose: () => void;
}

type Step = 1 | 2 | 3 | 4 | 5;

export default function AddWidgetDrawer({ onAdd, onClose }: AddWidgetDrawerProps) {
  const [step, setStep] = useState<Step>(1);
  const [selectedDomain, setSelectedDomain] = useState<Domain | null>(null);
  const [selectedMetric, setSelectedMetric] = useState<MetricDef | null>(null);
  const [selectedDimension, setSelectedDimension] = useState<DimensionDef | null>(null);
  const [widgetTitle, setWidgetTitle] = useState('');
  const [dataSourceType, setDataSourceType] = useState<DataSourceType>('rai');
  const [dataSourceName, setDataSourceName] = useState('RAI Platform');
  const [showDataSource, setShowDataSource] = useState(false);

  const viz = selectedMetric && selectedDimension
    ? recommendViz(selectedMetric.id, selectedDimension.id)
    : null;

  function goNext() {
    setStep((s) => Math.min(5, s + 1) as Step);
  }
  function goBack() {
    setStep((s) => Math.max(1, s - 1) as Step);
  }

  function handleSelectDomain(d: Domain) {
    setSelectedDomain(d);
    setSelectedMetric(null);
    setSelectedDimension(null);
    goNext();
  }

  function handleSelectMetric(m: MetricDef) {
    setSelectedMetric(m);
    // Pre-set dimension from metric default
    const def = DIMENSIONS.find((d) => d.id === m.defaultDimension) ?? DIMENSIONS[0];
    setSelectedDimension(def);
    setWidgetTitle(m.label);
    goNext();
  }

  function handleSelectDimension(d: DimensionDef) {
    setSelectedDimension(d);
    goNext();
  }

  function handleConfirmViz() {
    goNext(); // → step 5 summary
  }

  function handleAdd() {
    if (!viz || !selectedMetric) return;
    onAdd({
      title: widgetTitle || selectedMetric.label,
      type: viz.type,
      metricName: selectedMetric.id,
      defaultW: viz.defaultW,
      defaultH: viz.defaultH,
      dataSource: showDataSource ? { type: dataSourceType, name: dataSourceName || dataSourceType } : undefined,
    });
  }

  const TOTAL_STEPS = 5;

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          background: 'var(--color-bg-overlay)',
          zIndex: 'var(--z-modal-backdrop)',
        }}
      />

      {/* Drawer */}
      <div
        style={{
          position: 'fixed',
          top: 0,
          right: 0,
          width: 440,
          maxWidth: '100vw',
          height: '100vh',
          background: 'var(--color-bg-panel)',
          borderLeft: '1px solid var(--color-border-default)',
          boxShadow: 'var(--shadow-xl)',
          zIndex: 'var(--z-modal)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* ── Drawer header ──────────────────────────────────── */}
        <div
          style={{
            padding: 'var(--spacing-16) var(--spacing-20)',
            borderBottom: '1px solid var(--color-border-default)',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 12 }}>
            <div>
              <p style={{ margin: 0, fontSize: 'var(--font-size-body-sm)', fontWeight: 700, color: 'var(--color-text-primary)', letterSpacing: '-0.01em' }}>
                Add Widget
              </p>
              <p style={{ margin: '2px 0 0', fontSize: 'var(--font-size-sidebar-section)', color: 'var(--color-text-muted)' }}>
                {step === 1 && 'Choose the domain you want to monitor'}
                {step === 2 && `Metrics in ${selectedDomain?.label ?? ''}`}
                {step === 3 && `Choose how to break down ${selectedMetric?.label ?? ''}`}
                {step === 4 && 'Auto-recommended visualization'}
                {step === 5 && 'Review and add to dashboard'}
              </p>
            </div>
            <button
              onClick={onClose}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 28,
                height: 28,
                border: '1px solid var(--color-border-default)',
                borderRadius: 'var(--radius-md)',
                background: 'transparent',
                color: 'var(--color-text-secondary)',
                cursor: 'pointer',
              }}
            >
              <RiCloseLine size={14} />
            </button>
          </div>
          <StepIndicator current={step} total={TOTAL_STEPS} />
        </div>

        {/* ── Breadcrumb trail ───────────────────────────────── */}
        {step > 1 && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              padding: 'var(--spacing-8) var(--spacing-20)',
              borderBottom: '1px solid var(--color-border-muted)',
              flexShrink: 0,
              flexWrap: 'wrap',
            }}
          >
            {selectedDomain && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '2px 8px',
                  borderRadius: 'var(--radius-full)',
                  background: 'var(--color-bg-muted)',
                  border: '1px solid var(--color-border-default)',
                  fontSize: 'var(--font-size-sidebar-section)',
                  color: 'var(--color-text-secondary)',
                }}
              >
                {selectedDomain.label}
              </span>
            )}
            {selectedMetric && (
              <>
                <RiArrowRightLine size={10} style={{ color: 'var(--color-text-muted)' }} />
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    padding: '2px 8px',
                    borderRadius: 'var(--radius-full)',
                    background: 'var(--color-bg-muted)',
                    border: '1px solid var(--color-border-default)',
                    fontSize: 'var(--font-size-sidebar-section)',
                    color: 'var(--color-text-secondary)',
                  }}
                >
                  {selectedMetric.label}
                </span>
              </>
            )}
            {selectedDimension && step > 3 && (
              <>
                <RiArrowRightLine size={10} style={{ color: 'var(--color-text-muted)' }} />
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    padding: '2px 8px',
                    borderRadius: 'var(--radius-full)',
                    background: 'var(--color-bg-muted)',
                    border: '1px solid var(--color-border-default)',
                    fontSize: 'var(--font-size-sidebar-section)',
                    color: 'var(--color-text-secondary)',
                  }}
                >
                  by {selectedDimension.label}
                </span>
              </>
            )}
          </div>
        )}

        {/* ── Step content ───────────────────────────────────── */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 'var(--spacing-20)' }}>

          {/* Step 1 — Choose Domain */}
          {step === 1 && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              {DOMAINS.map((domain) => (
                <button
                  key={domain.id}
                  onClick={() => handleSelectDomain(domain)}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    gap: 8,
                    padding: 'var(--spacing-16)',
                    border: '1px solid var(--color-border-default)',
                    borderRadius: 'var(--radius-lg)',
                    background: 'var(--color-bg-elevated)',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'border-color var(--transition-fast), background var(--transition-fast)',
                  }}
                  onMouseEnter={(e) => {
                    const el = e.currentTarget as HTMLButtonElement;
                    el.style.borderColor = domain.color;
                    el.style.background = 'var(--color-bg-panel)';
                  }}
                  onMouseLeave={(e) => {
                    const el = e.currentTarget as HTMLButtonElement;
                    el.style.borderColor = 'var(--color-border-default)';
                    el.style.background = 'var(--color-bg-elevated)';
                  }}
                >
                  <span style={{ color: domain.color }}>{domain.icon}</span>
                  <div>
                    <p style={{ margin: 0, fontSize: 'var(--font-size-body-sm)', fontWeight: 600, color: 'var(--color-text-primary)' }}>
                      {domain.label}
                    </p>
                    <p style={{ margin: '3px 0 0', fontSize: 'var(--font-size-sidebar-section)', color: 'var(--color-text-muted)', lineHeight: 1.5 }}>
                      {domain.description}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Step 2 — Choose Metric */}
          {step === 2 && selectedDomain && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(METRICS_BY_DOMAIN[selectedDomain.id] ?? []).map((metric) => (
                <button
                  key={metric.id}
                  onClick={() => handleSelectMetric(metric)}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 12,
                    padding: 'var(--spacing-12) var(--spacing-16)',
                    border: '1px solid var(--color-border-default)',
                    borderRadius: 'var(--radius-lg)',
                    background: 'var(--color-bg-elevated)',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'border-color var(--transition-fast)',
                  }}
                  onMouseEnter={(e) => {
                    (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--color-primary)';
                  }}
                  onMouseLeave={(e) => {
                    (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--color-border-default)';
                  }}
                >
                  <span
                    style={{
                      marginTop: 2,
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: selectedDomain.color,
                      flexShrink: 0,
                    }}
                  />
                  <div>
                    <p style={{ margin: 0, fontSize: 'var(--font-size-body-sm)', fontWeight: 500, color: 'var(--color-text-primary)' }}>
                      {metric.label}
                    </p>
                    <p style={{ margin: '3px 0 0', fontSize: 'var(--font-size-sidebar-section)', color: 'var(--color-text-muted)', lineHeight: 1.5 }}>
                      {metric.description}
                    </p>
                  </div>
                  <RiArrowRightLine size={14} style={{ marginLeft: 'auto', color: 'var(--color-text-muted)', flexShrink: 0, alignSelf: 'center' }} />
                </button>
              ))}
            </div>
          )}

          {/* Step 3 — Choose Dimension */}
          {step === 3 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <p style={{ margin: '0 0 var(--spacing-12)', fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-secondary)', lineHeight: 1.6 }}>
                Choose how to break down <strong style={{ color: 'var(--color-text-primary)' }}>{selectedMetric?.label}</strong>. The dimension determines the grouping axis and drives the auto-visualization recommendation.
              </p>
              {DIMENSIONS.map((dim) => {
                const isSelected = selectedDimension?.id === dim.id;
                return (
                  <button
                    key={dim.id}
                    onClick={() => handleSelectDimension(dim)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: 'var(--spacing-12) var(--spacing-16)',
                      border: `1px solid ${isSelected ? 'var(--color-primary)' : 'var(--color-border-default)'}`,
                      borderRadius: 'var(--radius-lg)',
                      background: isSelected ? 'var(--color-bg-hover)' : 'var(--color-bg-elevated)',
                      cursor: 'pointer',
                      textAlign: 'left',
                      transition: 'border-color var(--transition-fast), background var(--transition-fast)',
                    }}
                    onMouseEnter={(e) => {
                      if (!isSelected) (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--color-primary)';
                    }}
                    onMouseLeave={(e) => {
                      if (!isSelected) (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--color-border-default)';
                    }}
                  >
                    <div style={{ flex: 1 }}>
                      <p style={{ margin: 0, fontSize: 'var(--font-size-body-sm)', fontWeight: isSelected ? 600 : 400, color: 'var(--color-text-primary)' }}>
                        {dim.label}
                      </p>
                      <p style={{ margin: '2px 0 0', fontSize: 'var(--font-size-sidebar-section)', color: 'var(--color-text-muted)' }}>
                        {dim.description}
                      </p>
                    </div>
                    {isSelected && (
                      <span
                        style={{
                          flexShrink: 0,
                          width: 18,
                          height: 18,
                          borderRadius: '50%',
                          background: 'var(--color-primary)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <RiCheckLine size={11} style={{ color: 'var(--color-text-inverse)' }} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Step 4 — Auto Visualization */}
          {step === 4 && viz && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <p style={{ margin: 0, fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-secondary)', lineHeight: 1.6 }}>
                Based on your selections, we recommend the following visualization. You can always change this later.
              </p>

              {/* Recommended card */}
              <div
                style={{
                  padding: 'var(--spacing-20)',
                  border: '2px solid var(--color-primary)',
                  borderRadius: 'var(--radius-lg)',
                  background: 'var(--color-bg-elevated)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: 44,
                      height: 44,
                      borderRadius: 'var(--radius-lg)',
                      background: 'var(--color-primary)',
                      color: 'var(--color-text-inverse)',
                      flexShrink: 0,
                    }}
                  >
                    {viz.icon}
                  </span>
                  <div>
                    <p style={{ margin: 0, fontSize: 'var(--font-size-body-sm)', fontWeight: 700, color: 'var(--color-text-primary)' }}>
                      {viz.label}
                    </p>
                    <p style={{ margin: '2px 0 0', fontSize: 'var(--font-size-sidebar-section)', color: 'var(--color-primary)', fontWeight: 500 }}>
                      Recommended
                    </p>
                  </div>
                </div>
                <p style={{ margin: 0, fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-secondary)', lineHeight: 1.6, borderTop: '1px solid var(--color-border-default)', paddingTop: 12 }}>
                  {viz.reason}
                </p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ padding: '2px 8px', borderRadius: 'var(--radius-full)', border: '1px solid var(--color-border-default)', fontSize: 'var(--font-size-sidebar-section)', color: 'var(--color-text-secondary)' }}>
                    {viz.defaultW} × {viz.defaultH} grid units
                  </span>
                  <span style={{ padding: '2px 8px', borderRadius: 'var(--radius-full)', border: '1px solid var(--color-border-default)', fontSize: 'var(--font-size-sidebar-section)', color: 'var(--color-text-secondary)' }}>
                    {selectedDimension?.label} dimension
                  </span>
                </div>
              </div>

              {/* Widget title */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label style={{ fontSize: 'var(--font-size-body-sm)', fontWeight: 600, color: 'var(--color-text-primary)' }}>
                  Widget Title
                </label>
                <input
                  type="text"
                  value={widgetTitle}
                  onChange={(e) => setWidgetTitle(e.target.value)}
                  placeholder="Enter a title for this widget…"
                  style={{
                    padding: '8px 12px',
                    border: '1px solid var(--color-border-default)',
                    borderRadius: 'var(--radius-md)',
                    fontSize: 'var(--font-size-body-sm)',
                    color: 'var(--color-text-primary)',
                    background: 'var(--color-bg-elevated)',
                    outline: 'none',
                    width: '100%',
                    boxSizing: 'border-box',
                    transition: 'border-color var(--transition-fast)',
                  }}
                  onFocus={(e) => ((e.currentTarget as HTMLInputElement).style.borderColor = 'var(--color-primary)')}
                  onBlur={(e) => ((e.currentTarget as HTMLInputElement).style.borderColor = 'var(--color-border-default)')}
                />
              </div>

              {/* Data source (optional) */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button
                  onClick={() => setShowDataSource((v) => !v)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 'var(--font-size-body-sm)',
                    fontWeight: 600,
                    color: showDataSource ? 'var(--color-primary)' : 'var(--color-text-secondary)',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    padding: 0,
                    width: 'fit-content',
                  }}
                >
                  <span style={{ fontSize: 14, lineHeight: 1 }}>{showDataSource ? '▾' : '▸'}</span>
                  Tag a data source <span style={{ fontWeight: 400, color: 'var(--color-text-muted)' }}>(optional)</span>
                </button>
                {showDataSource && (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <select
                      value={dataSourceType}
                      onChange={(e) => {
                        const t = e.target.value as DataSourceType;
                        setDataSourceType(t);
                        const opt = DATA_SOURCE_OPTIONS.find((o) => o.type === t);
                        setDataSourceName(opt?.label ?? t);
                      }}
                      style={{
                        flex: '0 0 auto',
                        padding: '7px 10px',
                        border: '1px solid var(--color-border-default)',
                        borderRadius: 'var(--radius-md)',
                        fontSize: 'var(--font-size-body-sm)',
                        color: 'var(--color-text-primary)',
                        background: 'var(--color-bg-elevated)',
                        cursor: 'pointer',
                        outline: 'none',
                      }}
                    >
                      {DATA_SOURCE_OPTIONS.map((o) => (
                        <option key={o.type} value={o.type}>{o.label}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={dataSourceName}
                      onChange={(e) => setDataSourceName(e.target.value)}
                      placeholder="Display name…"
                      style={{
                        flex: 1,
                        padding: '7px 10px',
                        border: '1px solid var(--color-border-default)',
                        borderRadius: 'var(--radius-md)',
                        fontSize: 'var(--font-size-body-sm)',
                        color: 'var(--color-text-primary)',
                        background: 'var(--color-bg-elevated)',
                        outline: 'none',
                        boxSizing: 'border-box',
                      }}
                      onFocus={(e) => ((e.currentTarget as HTMLInputElement).style.borderColor = 'var(--color-primary)')}
                      onBlur={(e) => ((e.currentTarget as HTMLInputElement).style.borderColor = 'var(--color-border-default)')}
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Step 5 — Summary / Confirm */}
          {step === 5 && viz && selectedMetric && selectedDomain && selectedDimension && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div
                style={{
                  padding: 'var(--spacing-16)',
                  border: '1px solid var(--color-border-default)',
                  borderRadius: 'var(--radius-lg)',
                  background: 'var(--color-bg-elevated)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                <p style={{ margin: 0, fontSize: 'var(--font-size-body-sm)', fontWeight: 700, color: 'var(--color-text-primary)' }}>
                  Widget Summary
                </p>
                {[
                  { label: 'Title', value: widgetTitle || selectedMetric.label },
                  { label: 'Domain', value: selectedDomain.label },
                  { label: 'Metric', value: selectedMetric.label },
                  { label: 'Dimension', value: selectedDimension.label },
                  { label: 'Visualization', value: viz.label },
                  { label: 'Default Size', value: `${viz.defaultW} × ${viz.defaultH} grid units` },
                  ...(showDataSource ? [{ label: 'Data Source', value: dataSourceName || dataSourceType }] : []),
                ].map(({ label, value }) => (
                  <div key={label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--color-border-muted)', paddingTop: 8 }}>
                    <span style={{ fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-muted)' }}>{label}</span>
                    <span style={{ fontSize: 'var(--font-size-body-sm)', fontWeight: 500, color: 'var(--color-text-primary)' }}>{value}</span>
                  </div>
                ))}
              </div>
              <p style={{ margin: 0, fontSize: 'var(--font-size-sidebar-section)', color: 'var(--color-text-muted)', lineHeight: 1.6 }}>
                The widget will be placed at the bottom of the current dashboard. Switch to <strong>Edit mode</strong> to drag, resize, or remove it.
              </p>
            </div>
          )}
        </div>

        {/* ── Footer ─────────────────────────────────────────── */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: 'var(--spacing-16) var(--spacing-20)',
            borderTop: '1px solid var(--color-border-default)',
            flexShrink: 0,
          }}
        >
          {step > 1 ? (
            <button
              onClick={goBack}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '7px 14px',
                border: '1px solid var(--color-border-default)',
                borderRadius: 'var(--radius-md)',
                background: 'transparent',
                fontSize: 'var(--font-size-body-sm)',
                fontWeight: 500,
                color: 'var(--color-text-secondary)',
                cursor: 'pointer',
              }}
            >
              <RiArrowLeftLine size={13} />
              Back
            </button>
          ) : (
            <button
              onClick={onClose}
              style={{
                padding: '7px 14px',
                border: '1px solid var(--color-border-default)',
                borderRadius: 'var(--radius-md)',
                background: 'transparent',
                fontSize: 'var(--font-size-body-sm)',
                fontWeight: 500,
                color: 'var(--color-text-secondary)',
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
          )}

          {/* Right CTA — changes per step */}
          {step < 4 && (
            <span style={{ fontSize: 'var(--font-size-sidebar-section)', color: 'var(--color-text-muted)' }}>
              Select an option to continue
            </span>
          )}
          {step === 4 && (
            <button
              onClick={handleConfirmViz}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '7px 18px',
                border: 'none',
                borderRadius: 'var(--radius-md)',
                background: 'var(--color-primary)',
                fontSize: 'var(--font-size-body-sm)',
                fontWeight: 600,
                color: 'var(--color-text-inverse)',
                cursor: 'pointer',
              }}
            >
              Looks good
              <RiArrowRightLine size={13} />
            </button>
          )}
          {step === 5 && (
            <button
              onClick={handleAdd}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '7px 18px',
                border: 'none',
                borderRadius: 'var(--radius-md)',
                background: 'var(--color-primary)',
                fontSize: 'var(--font-size-body-sm)',
                fontWeight: 600,
                color: 'var(--color-text-inverse)',
                cursor: 'pointer',
              }}
            >
              <RiCheckLine size={14} />
              Add to Dashboard
            </button>
          )}
        </div>
      </div>
    </>
  );
}
