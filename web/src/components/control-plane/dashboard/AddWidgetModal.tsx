import React, { useState } from 'react';
import {
  RiBarChart2Line,
  RiBarChartBoxLine,
  RiCloseLine,
  RiDashboardLine,
  RiLayoutGridLine,
  RiLineChartLine,
  RiRadarLine,
  RiShieldCheckLine,
  RiTable2,
  RiTempHotLine,
} from 'react-icons/ri';

import type { WidgetType } from '../../../types/controlPlane';

// ─── Widget type catalogue ────────────────────────────────────────────────────

interface WidgetTypeDef {
  type: WidgetType;
  label: string;
  description: string;
  icon: React.ReactNode;
  defaultW: number;
  defaultH: number;
}

const WIDGET_CATALOGUE: WidgetTypeDef[] = [
  {
    type: 'metric-card',
    label: 'Metric Card',
    description: 'Single KPI value with trend indicator',
    icon: <RiDashboardLine size={22} />,
    defaultW: 3,
    defaultH: 2,
  },
  {
    type: 'line-chart',
    label: 'Line Chart',
    description: 'Time-series line chart for trends',
    icon: <RiLineChartLine size={22} />,
    defaultW: 6,
    defaultH: 3,
  },
  {
    type: 'bar-chart',
    label: 'Bar Chart',
    description: 'Compare values across categories',
    icon: <RiBarChart2Line size={22} />,
    defaultW: 6,
    defaultH: 3,
  },
  {
    type: 'area-chart',
    label: 'Area Chart',
    description: 'Stacked area for cumulative metrics',
    icon: <RiBarChartBoxLine size={22} />,
    defaultW: 6,
    defaultH: 3,
  },
  {
    type: 'gauge',
    label: 'Gauge',
    description: 'Circular gauge for threshold KPIs',
    icon: <RiRadarLine size={22} />,
    defaultW: 3,
    defaultH: 3,
  },
  {
    type: 'heatmap',
    label: 'Heatmap',
    description: 'Activity density over time',
    icon: <RiTempHotLine size={22} />,
    defaultW: 6,
    defaultH: 3,
  },
  {
    type: 'data-table',
    label: 'Data Table',
    description: 'Sortable tabular data',
    icon: <RiTable2 size={22} />,
    defaultW: 6,
    defaultH: 4,
  },
  {
    type: 'alert-list',
    label: 'Alert List',
    description: 'Live firing alerts feed',
    icon: <RiShieldCheckLine size={22} />,
    defaultW: 6,
    defaultH: 4,
  },
  {
    type: 'slo-tracker',
    label: 'SLO Tracker',
    description: 'SLO compliance + error budget',
    icon: <RiLayoutGridLine size={22} />,
    defaultW: 6,
    defaultH: 4,
  },
];

// ─── Metric options ───────────────────────────────────────────────────────────

const METRIC_OPTIONS: { value: string; label: string }[] = [
  { value: 'total_llm_requests', label: 'Total LLM Requests' },
  { value: 'avg_latency_p95', label: 'Avg Latency p95' },
  { value: 'total_tokens', label: 'Total Tokens' },
  { value: 'total_cost', label: 'Total Cost' },
  { value: 'mtd_cost', label: 'Month-to-Date Cost' },
  { value: 'projected_month_end', label: 'Projected Month End Cost' },
  { value: 'cost_per_1k_tokens', label: 'Cost per 1K Tokens' },
  { value: 'agent_runs_24h', label: 'Agent Runs (24h)' },
  { value: 'hitl_pending', label: 'HITL Pending' },
  { value: 'avg_run_duration', label: 'Avg Run Duration' },
  { value: 'agent_success_rate', label: 'Agent Success Rate' },
  { value: 'llm_requests_over_time', label: 'LLM Requests Over Time' },
  { value: 'token_usage_by_model', label: 'Token Usage by Model' },
  { value: 'cost_over_time', label: 'Cost Over Time' },
  { value: 'agent_run_duration', label: 'Agent Run Duration' },
  { value: 'llm_errors_over_time', label: 'LLM Errors Over Time' },
  { value: 'active_alerts', label: 'Active Alerts' },
  { value: 'slos', label: 'SLOs' },
  { value: 'top_agents_by_cost', label: 'Top Agents by Cost (Table)' },
];

// ─── Props ────────────────────────────────────────────────────────────────────

interface AddWidgetModalProps {
  onAdd: (widget: {
    title: string;
    type: WidgetType;
    metricName: string;
    defaultW: number;
    defaultH: number;
  }) => void;
  onClose: () => void;
}

// ─── Modal steps ─────────────────────────────────────────────────────────────

type Step = 'pick-type' | 'configure';

export default function AddWidgetModal({ onAdd, onClose }: AddWidgetModalProps) {
  const [step, setStep] = useState<Step>('pick-type');
  const [selectedType, setSelectedType] = useState<WidgetTypeDef | null>(null);
  const [title, setTitle] = useState('');
  const [metricName, setMetricName] = useState(METRIC_OPTIONS[0].value);

  function handleSelectType(def: WidgetTypeDef) {
    setSelectedType(def);
    setTitle(def.label);
    setMetricName(METRIC_OPTIONS[0].value);
    setStep('configure');
  }

  function handleAdd() {
    if (!selectedType) return;
    onAdd({
      title: title.trim() || selectedType.label,
      type: selectedType.type,
      metricName,
      defaultW: selectedType.defaultW,
      defaultH: selectedType.defaultH,
    });
  }

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.45)',
          zIndex: 1000,
        }}
      />

      {/* Modal */}
      <div
        style={{
          position: 'fixed',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          width: 640,
          maxWidth: 'calc(100vw - 32px)',
          maxHeight: 'calc(100vh - 64px)',
          background: 'var(--color-bg-panel, #ffffff)',
          border: '1px solid var(--color-border-default, #e2e8f0)',
          borderRadius: 12,
          boxShadow: '0 24px 48px rgba(0,0,0,0.18)',
          display: 'flex',
          flexDirection: 'column',
          zIndex: 1001,
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '16px 20px',
            borderBottom: '1px solid var(--color-border-light, #f1f5f9)',
            flexShrink: 0,
          }}
        >
          <div>
            <h3
              style={{
                margin: 0,
                fontSize: 16,
                fontWeight: 700,
                color: 'var(--color-text-primary, #1e293b)',
              }}
            >
              {step === 'pick-type' ? 'Add Widget' : `Configure — ${selectedType?.label}`}
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--color-text-secondary, #64748b)' }}>
              {step === 'pick-type'
                ? 'Choose a widget type to add to your dashboard'
                : 'Set the title and data source for this widget'}
            </p>
          </div>
          <button
            onClick={onClose}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 32,
              height: 32,
              border: '1px solid var(--color-border-default, #e2e8f0)',
              borderRadius: 6,
              background: 'transparent',
              cursor: 'pointer',
              color: 'var(--color-text-secondary, #64748b)',
            }}
          >
            <RiCloseLine size={16} />
          </button>
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 20 }}>
          {step === 'pick-type' ? (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: 12,
              }}
            >
              {WIDGET_CATALOGUE.map((def) => (
                <button
                  key={def.type}
                  onClick={() => handleSelectType(def)}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    gap: 8,
                    padding: 14,
                    border: '1px solid var(--color-border-default, #e2e8f0)',
                    borderRadius: 8,
                    background: 'var(--color-bg-default, #f8fafc)',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'border-color 120ms, background 120ms',
                  }}
                  onMouseEnter={(e) => {
                    (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--color-primary, #6366f1)';
                    (e.currentTarget as HTMLButtonElement).style.background = 'var(--color-bg-panel, #ffffff)';
                  }}
                  onMouseLeave={(e) => {
                    (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--color-border-default, #e2e8f0)';
                    (e.currentTarget as HTMLButtonElement).style.background = 'var(--color-bg-default, #f8fafc)';
                  }}
                >
                  <span style={{ color: 'var(--color-primary, #6366f1)' }}>{def.icon}</span>
                  <div>
                    <p
                      style={{
                        margin: 0,
                        fontSize: 13,
                        fontWeight: 600,
                        color: 'var(--color-text-primary, #1e293b)',
                      }}
                    >
                      {def.label}
                    </p>
                    <p
                      style={{
                        margin: '3px 0 0',
                        fontSize: 11,
                        color: 'var(--color-text-secondary, #64748b)',
                        lineHeight: 1.4,
                      }}
                    >
                      {def.description}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              {/* Widget preview badge */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: 14,
                  background: 'var(--color-bg-default, #f8fafc)',
                  border: '1px solid var(--color-border-light, #f1f5f9)',
                  borderRadius: 8,
                }}
              >
                <span
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: 40,
                    height: 40,
                    borderRadius: 8,
                    background: 'var(--color-primary, #6366f1)',
                    color: '#fff',
                    flexShrink: 0,
                  }}
                >
                  {selectedType?.icon}
                </span>
                <div>
                  <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: 'var(--color-text-primary, #1e293b)' }}>
                    {selectedType?.label}
                  </p>
                  <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--color-text-secondary, #64748b)' }}>
                    Default size: {selectedType?.defaultW} × {selectedType?.defaultH} grid units
                  </p>
                </div>
                <button
                  onClick={() => setStep('pick-type')}
                  style={{
                    marginLeft: 'auto',
                    fontSize: 12,
                    color: 'var(--color-primary, #6366f1)',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    fontWeight: 500,
                  }}
                >
                  Change
                </button>
              </div>

              {/* Title field */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                    color: 'var(--color-text-primary, #1e293b)',
                  }}
                >
                  Widget Title
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Enter widget title…"
                  style={{
                    padding: '8px 12px',
                    border: '1px solid var(--color-border-default, #e2e8f0)',
                    borderRadius: 6,
                    fontSize: 14,
                    color: 'var(--color-text-primary, #1e293b)',
                    background: 'var(--color-bg-default, #ffffff)',
                    outline: 'none',
                    width: '100%',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              {/* Metric / data source field */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                    color: 'var(--color-text-primary, #1e293b)',
                  }}
                >
                  Data Source (Metric)
                </label>
                <select
                  value={metricName}
                  onChange={(e) => setMetricName(e.target.value)}
                  style={{
                    padding: '8px 12px',
                    border: '1px solid var(--color-border-default, #e2e8f0)',
                    borderRadius: 6,
                    fontSize: 14,
                    color: 'var(--color-text-primary, #1e293b)',
                    background: 'var(--color-bg-default, #ffffff)',
                    outline: 'none',
                    width: '100%',
                    boxSizing: 'border-box',
                    cursor: 'pointer',
                  }}
                >
                  {METRIC_OPTIONS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <p style={{ margin: 0, fontSize: 11, color: 'var(--color-text-secondary, #94a3b8)' }}>
                  The widget will query this metric for data.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer — only shown in configure step */}
        {step === 'configure' && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 8,
              padding: '14px 20px',
              borderTop: '1px solid var(--color-border-light, #f1f5f9)',
              flexShrink: 0,
            }}
          >
            <button
              onClick={onClose}
              style={{
                padding: '7px 16px',
                border: '1px solid var(--color-border-default, #e2e8f0)',
                borderRadius: 6,
                background: 'transparent',
                fontSize: 13,
                fontWeight: 500,
                color: 'var(--color-text-secondary, #64748b)',
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
            <button
              onClick={handleAdd}
              style={{
                padding: '7px 20px',
                border: '1px solid var(--color-primary, #6366f1)',
                borderRadius: 6,
                background: 'var(--color-primary, #6366f1)',
                fontSize: 13,
                fontWeight: 600,
                color: '#ffffff',
                cursor: 'pointer',
              }}
            >
              Add Widget
            </button>
          </div>
        )}
      </div>
    </>
  );
}
