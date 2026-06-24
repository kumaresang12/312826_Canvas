import React, { useState, useRef, useEffect } from 'react';
import {
  RiArrowDownSLine,
  RiArrowUpLine,
  RiArrowDownLine,
  RiEyeLine,
  RiFilterLine,
  RiMoreLine,
  RiSearchLine,
} from 'react-icons/ri';

import type { AgentError, ErrorSeverity } from '../../../mocks/controlPlane/mockErrors';
import { MOCK_ERRORS, ERROR_TREND_DATA, TOP_AFFECTED_AGENTS } from '../../../mocks/controlPlane/mockErrors';
import AreaChart from '../shared/charts/AreaChart';
import InlineBarList from '../shared/InlineBarList';

// ─── Severity helpers ─────────────────────────────────────────────────────────

const SEV_COLOR: Record<ErrorSeverity, string> = {
  high: 'var(--color-danger)',
  medium: 'var(--color-warning)',
  low: 'var(--color-success)',
};

const SEV_BG: Record<ErrorSeverity, string> = {
  high: 'var(--color-danger-light)',
  medium: 'var(--color-warning-light)',
  low: 'var(--color-success-light)',
};

// ─── Agent bar colors ─────────────────────────────────────────────────────────

const AGENT_BAR_COLORS = [
  'var(--color-danger)',
  'var(--color-warning)',
  'var(--color-primary)',
  'var(--color-success)',
  'var(--color-text-muted)',
];

// ─── FilterDropdown ───────────────────────────────────────────────────────────

function FilterDropdown({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: string[];
  value: string;
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const display = value === '' ? label : value;

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        onClick={() => setOpen((o) => !o)}
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 4,
          padding: '6px 10px',
          border: '1px solid var(--color-border-default)',
          borderRadius: 'var(--radius-md)',
          background: 'var(--color-bg-panel)',
          color: value ? 'var(--color-text-primary)' : 'var(--color-text-secondary)',
          fontSize: 'var(--font-size-body-sm)',
          cursor: 'pointer',
          whiteSpace: 'nowrap',
        }}
      >
        {display}
        <RiArrowDownSLine size={13} />
      </button>
      {open && (
        <div
          style={{
            position: 'absolute', top: 36, left: 0, zIndex: 200,
            background: 'var(--color-bg-panel)',
            border: '1px solid var(--color-border-default)',
            borderRadius: 'var(--radius-md)',
            boxShadow: '0 4px 16px rgba(0,0,0,0.12)',
            minWidth: 160, overflow: 'hidden',
          }}
        >
          {[label, ...options].map((opt, i) => (
            <button
              key={opt}
              onClick={() => { onChange(i === 0 ? '' : opt); setOpen(false); }}
              style={{
                display: 'block', width: '100%', padding: '8px 14px',
                border: 'none',
                background: (i === 0 ? value === '' : value === opt) ? 'var(--color-bg-hover)' : 'transparent',
                textAlign: 'left', fontSize: 'var(--font-size-body-sm)',
                color: 'var(--color-text-primary)', cursor: 'pointer',
              }}
              onMouseEnter={(e) => ((e.currentTarget as HTMLButtonElement).style.background = 'var(--color-bg-hover)')}
              onMouseLeave={(e) => ((e.currentTarget as HTMLButtonElement).style.background = (i === 0 ? value === '' : value === opt) ? 'var(--color-bg-hover)' : 'transparent')}
            >
              {opt}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── RowMenu ──────────────────────────────────────────────────────────────────

function RowMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          width: 28, height: 28,
          border: '1px solid var(--color-border-muted)',
          borderRadius: 'var(--radius-md)',
          background: 'transparent',
          color: 'var(--color-text-muted)',
          cursor: 'pointer',
        }}
      >
        <RiMoreLine size={14} />
      </button>
      {open && (
        <div
          style={{
            position: 'absolute', top: 32, right: 0, zIndex: 200,
            background: 'var(--color-bg-panel)',
            border: '1px solid var(--color-border-default)',
            borderRadius: 'var(--radius-md)',
            boxShadow: '0 4px 16px rgba(0,0,0,0.12)',
            minWidth: 140, overflow: 'hidden',
          }}
        >
          {['View Details', 'View Traces', 'Resolve', 'Ignore'].map((item) => (
            <button
              key={item}
              onClick={(e) => { e.stopPropagation(); setOpen(false); }}
              style={{
                display: 'block', width: '100%', padding: '8px 14px',
                border: 'none', background: 'transparent',
                textAlign: 'left', fontSize: 'var(--font-size-body-sm)',
                color: item === 'Ignore' ? 'var(--color-danger)' : 'var(--color-text-primary)',
                cursor: 'pointer',
              }}
              onMouseEnter={(e) => ((e.currentTarget as HTMLButtonElement).style.background = 'var(--color-bg-hover)')}
              onMouseLeave={(e) => ((e.currentTarget as HTMLButtonElement).style.background = 'transparent')}
            >
              {item}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── KPI Card ─────────────────────────────────────────────────────────────────

function KpiCard({
  label,
  value,
  delta,
  deltaLabel,
  deltaGood,
  valueBadge,
}: {
  label: string;
  value: string;
  delta: string;
  deltaLabel?: string;
  deltaGood: boolean;
  valueBadge?: { text: string; color: string; bg: string };
}) {
  const positive = delta.startsWith('+');
  const isGood = positive ? deltaGood : !deltaGood;
  const color = isGood ? 'var(--color-success)' : 'var(--color-danger)';

  return (
    <div
      style={{
        flex: 1, padding: 16,
        border: '1px solid var(--color-border-default)',
        borderRadius: 8,
        background: 'var(--color-bg-panel)',
        minWidth: 0,
      }}
    >
      <p style={{ margin: '0 0 4px', fontSize: 11, fontWeight: 600, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
        {label}
      </p>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
        <p style={{ margin: 0, fontSize: 22, fontWeight: 700, color: 'var(--color-text-primary)' }}>
          {value}
        </p>
        {valueBadge && (
          <span style={{ padding: '2px 8px', borderRadius: 999, fontSize: 12, fontWeight: 600, background: valueBadge.bg, color: valueBadge.color }}>
            {valueBadge.text}
          </span>
        )}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        {positive ? <RiArrowUpLine size={13} style={{ color }} /> : <RiArrowDownLine size={13} style={{ color }} />}
        <span style={{ fontSize: 12, fontWeight: 600, color }}>{delta}</span>
        <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>{deltaLabel ?? 'vs yesterday'}</span>
      </div>
    </div>
  );
}

// ─── Right panel — Error Trend + Top Affected Agents ─────────────────────────

function ErrorSidePanel() {
  const xData: string[] = [];
  for (let i = 0; i < 24; i++) {
    xData.push(`Hour ${i}`);
  }

  return (
    <div
      style={{
        width: 300,
        flexShrink: 0,
        borderLeft: '1px solid var(--color-border-default)',
        background: 'var(--color-bg-panel)',
        display: 'flex',
        flexDirection: 'column',
        overflowY: 'auto',
        padding: 16,
        gap: 20,
      }}
    >
      {/* Error Trend */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-text-primary)' }}>Error Trend</span>
          <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>By Occurrences</span>
        </div>
        <AreaChart
          xData={xData}
          series={[{
            name: 'Errors',
            data: ERROR_TREND_DATA,
            color: 'var(--color-danger)',
            areaColorTop: 'rgba(239,68,68,0.25)',
            areaColorBottom: 'rgba(239,68,68,0.02)',
          }]}
          height={160}
        />
      </div>

      {/* Top Affected Agents */}
      <div>
        <p style={{ margin: '0 0 12px', fontSize: 13, fontWeight: 700, color: 'var(--color-text-primary)' }}>
          Top Affected Agents
        </p>
        <InlineBarList
          items={TOP_AFFECTED_AGENTS.map((item, i) => ({
            label: item.agent,
            value: item.count,
            color: AGENT_BAR_COLORS[i % AGENT_BAR_COLORS.length],
          }))}
        />
      </div>
    </div>
  );
}

// ─── Main View ────────────────────────────────────────────────────────────────

export default function ObservabilityErrorsView() {
  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [agentFilter, setAgentFilter] = useState('');
  const [envFilter, setEnvFilter] = useState('');
  const [groupBy, setGroupBy] = useState('');

  const allAgents = Array.from(new Set(MOCK_ERRORS.map((e) => e.agent)));

  const filtered = MOCK_ERRORS.filter((err) => {
    if (search && !err.message.toLowerCase().includes(search.toLowerCase()) && !err.agent.toLowerCase().includes(search.toLowerCase())) return false;
    if (severityFilter && err.severity !== severityFilter.toLowerCase()) return false;
    if (agentFilter && err.agent !== agentFilter) return false;
    return true;
  });

  const thStyle: React.CSSProperties = {
    padding: '8px 12px',
    textAlign: 'left',
    fontSize: 11,
    fontWeight: 600,
    color: 'var(--color-text-muted)',
    textTransform: 'uppercase',
    letterSpacing: '0.06em',
    borderBottom: '1px solid var(--color-border-default)',
    whiteSpace: 'nowrap',
    background: 'var(--color-bg-muted)',
  };

  const tdStyle: React.CSSProperties = {
    padding: '10px 12px',
    borderBottom: '1px solid var(--color-border-muted)',
    verticalAlign: 'middle',
    fontSize: 13,
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Header */}
      <div style={{ padding: '20px 24px 0', flexShrink: 0 }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: 'var(--color-text-primary)' }}>
          Error Explorer
        </h2>
        <p style={{ margin: '4px 0 16px', fontSize: 13, color: 'var(--color-text-muted)' }}>
          Discover, analyze and resolve errors across your AI applications
        </p>
      </div>

      {/* KPI Cards */}
      <div style={{ display: 'flex', gap: 12, padding: '0 24px 16px', flexShrink: 0 }}>
        <KpiCard label="Total Errors" value="1,248" delta="+22.0%" deltaGood={false} />
        <KpiCard label="Unique Errors" value="86" delta="+12.3%" deltaGood={false} />
        <KpiCard label="Affected Traces" value="642" delta="+18.1%" deltaGood={false} />
        <KpiCard label="MTTR" value="24m 32s" delta="-8.7%" deltaGood={false} />
        <KpiCard
          label="Impact"
          value="High"
          delta="+0%"
          deltaLabel="vs yesterday"
          deltaGood={false}
          valueBadge={{ text: 'High', color: 'var(--color-danger)', bg: 'var(--color-danger-light)' }}
        />
      </div>

      {/* Filter bar */}
      <div
        style={{
          display: 'flex', gap: 8, padding: '12px 24px',
          alignItems: 'center',
          borderTop: '1px solid var(--color-border-default)',
          borderBottom: '1px solid var(--color-border-default)',
          flexShrink: 0, flexWrap: 'wrap',
          background: 'var(--color-bg-panel)',
        }}
      >
        <div style={{ position: 'relative', flex: '0 0 220px' }}>
          <RiSearchLine size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)', pointerEvents: 'none' }} />
          <input
            type="text"
            placeholder="Search errors..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              width: '100%', paddingLeft: 28, paddingRight: 8, paddingTop: 6, paddingBottom: 6,
              border: '1px solid var(--color-border-default)',
              borderRadius: 'var(--radius-md)',
              background: 'var(--color-bg-panel)',
              color: 'var(--color-text-primary)',
              fontSize: 'var(--font-size-body-sm)',
              outline: 'none', boxSizing: 'border-box',
            }}
          />
        </div>
        <FilterDropdown label="All Severity" options={['High', 'Medium', 'Low']} value={severityFilter} onChange={setSeverityFilter} />
        <FilterDropdown label="All Agents" options={allAgents} value={agentFilter} onChange={setAgentFilter} />
        <FilterDropdown label="All Environments" options={['Production', 'Staging', 'Development']} value={envFilter} onChange={setEnvFilter} />
        <span style={{ fontSize: 12, color: 'var(--color-text-muted)', padding: '6px 8px', border: '1px solid var(--color-border-default)', borderRadius: 'var(--radius-md)', background: 'var(--color-bg-panel)', whiteSpace: 'nowrap' }}>
          May 12, 12:00 AM – May 13, 12:00 AM
        </span>
        <FilterDropdown label="Group by: Error Message" options={['Error Type', 'Agent', 'Severity']} value={groupBy} onChange={setGroupBy} />
      </div>

      {/* Content: table + side panel */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden', minHeight: 0 }}>
        {/* Table */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '0 24px 24px', minWidth: 0 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr>
                <th style={{ ...thStyle, maxWidth: 320 }}>Error Message</th>
                <th style={thStyle}>Severity</th>
                <th style={thStyle}>Affected Traces</th>
                <th style={thStyle}>Occurrences</th>
                <th style={thStyle}>First Seen</th>
                <th style={thStyle}>Last Seen</th>
                <th style={thStyle}>Agent</th>
                <th style={{ ...thStyle, textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((err) => (
                <tr
                  key={err.id}
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={(e) => ((e.currentTarget as HTMLTableRowElement).style.background = 'var(--color-bg-hover)')}
                  onMouseLeave={(e) => ((e.currentTarget as HTMLTableRowElement).style.background = 'transparent')}
                >
                  <td style={{ ...tdStyle, maxWidth: 320 }}>
                    <span
                      style={{
                        display: 'block',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        color: 'var(--color-text-primary)',
                        fontFamily: 'monospace',
                        fontSize: 12,
                        maxWidth: 320,
                      }}
                      title={err.message}
                    >
                      {err.message}
                    </span>
                  </td>
                  <td style={tdStyle}>
                    <span
                      style={{
                        display: 'inline-flex', alignItems: 'center',
                        padding: '2px 8px', borderRadius: 999, fontSize: 12, fontWeight: 600,
                        background: SEV_BG[err.severity],
                        color: SEV_COLOR[err.severity],
                        textTransform: 'capitalize',
                      }}
                    >
                      {err.severity}
                    </span>
                  </td>
                  <td style={{ ...tdStyle, color: 'var(--color-text-secondary)' }}>{err.affectedTraces}</td>
                  <td style={{ ...tdStyle, color: 'var(--color-text-secondary)' }}>{err.occurrences}</td>
                  <td style={{ ...tdStyle, color: 'var(--color-text-muted)', whiteSpace: 'nowrap', fontSize: 12 }}>{err.firstSeen}</td>
                  <td style={{ ...tdStyle, color: 'var(--color-text-muted)', whiteSpace: 'nowrap', fontSize: 12 }}>{err.lastSeen}</td>
                  <td style={{ ...tdStyle, color: 'var(--color-text-secondary)' }}>{err.agent}</td>
                  <td style={{ ...tdStyle, textAlign: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, justifyContent: 'center' }} onClick={(e) => e.stopPropagation()}>
                      <button
                        style={{
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          width: 28, height: 28,
                          border: '1px solid var(--color-border-muted)',
                          borderRadius: 'var(--radius-md)',
                          background: 'transparent',
                          color: 'var(--color-text-muted)',
                          cursor: 'pointer',
                        }}
                      >
                        <RiEyeLine size={14} />
                      </button>
                      <RowMenu />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Side panel */}
        <ErrorSidePanel />
      </div>
    </div>
  );
}
