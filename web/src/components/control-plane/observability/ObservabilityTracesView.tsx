import React, { useState, useRef, useEffect } from 'react';
import {
  RiArrowDownSLine,
  RiArrowUpLine,
  RiArrowDownLine,
  RiCircleFill,
  RiCloseLine,
  RiEyeLine,
  RiFilterLine,
  RiLayoutColumnLine,
  RiMoreLine,
  RiSearchLine,
} from 'react-icons/ri';

import type { Trace, TraceStatus } from '../../../mocks/controlPlane/mockTraces';
import { MOCK_TRACES, getTraceById } from '../../../mocks/controlPlane/mockTraces';

// ─── Status helpers ───────────────────────────────────────────────────────────

const STATUS_COLOR: Record<TraceStatus, string> = {
  success: 'var(--color-success)',
  error: 'var(--color-danger)',
  running: 'var(--color-primary)',
};

const STATUS_BG: Record<TraceStatus, string> = {
  success: 'var(--color-success-light)',
  error: 'var(--color-danger-light)',
  running: 'var(--color-bg-muted)',
};

const SPAN_TYPE_COLOR: Record<string, string> = {
  llm: 'var(--color-primary)',
  tool: 'var(--color-warning)',
  agent: 'var(--color-success)',
  retry: 'var(--color-danger)',
};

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
            position: 'absolute',
            top: 36,
            left: 0,
            zIndex: 200,
            background: 'var(--color-bg-panel)',
            border: '1px solid var(--color-border-default)',
            borderRadius: 'var(--radius-md)',
            boxShadow: '0 4px 16px rgba(0,0,0,0.12)',
            minWidth: 160,
            overflow: 'hidden',
          }}
        >
          {[label, ...options].map((opt, i) => (
            <button
              key={opt}
              onClick={() => { onChange(i === 0 ? '' : opt); setOpen(false); }}
              style={{
                display: 'block',
                width: '100%',
                padding: '8px 14px',
                border: 'none',
                background: (i === 0 ? value === '' : value === opt) ? 'var(--color-bg-hover)' : 'transparent',
                textAlign: 'left',
                fontSize: 'var(--font-size-body-sm)',
                color: 'var(--color-text-primary)',
                cursor: 'pointer',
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
            minWidth: 140,
            overflow: 'hidden',
          }}
        >
          {['View Details', 'Copy Trace ID', 'Export', 'Report Issue'].map((item) => (
            <button
              key={item}
              onClick={(e) => { e.stopPropagation(); setOpen(false); }}
              style={{
                display: 'block', width: '100%', padding: '8px 14px',
                border: 'none', background: 'transparent',
                textAlign: 'left', fontSize: 'var(--font-size-body-sm)',
                color: 'var(--color-text-primary)', cursor: 'pointer',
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
}: {
  label: string;
  value: string;
  delta: string;
  deltaLabel?: string;
  deltaGood: boolean;
}) {
  const positive = delta.startsWith('+');
  const isGood = positive ? deltaGood : !deltaGood;
  const color = isGood ? 'var(--color-success)' : 'var(--color-danger)';

  return (
    <div
      style={{
        flex: 1,
        padding: 16,
        border: '1px solid var(--color-border-default)',
        borderRadius: 8,
        background: 'var(--color-bg-panel)',
        minWidth: 0,
      }}
    >
      <p style={{ margin: '0 0 4px', fontSize: 11, fontWeight: 600, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
        {label}
      </p>
      <p style={{ margin: '0 0 6px', fontSize: 22, fontWeight: 700, color: 'var(--color-text-primary)' }}>
        {value}
      </p>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        {positive ? <RiArrowUpLine size={13} style={{ color }} /> : <RiArrowDownLine size={13} style={{ color }} />}
        <span style={{ fontSize: 12, fontWeight: 600, color }}>{delta}</span>
        <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>{deltaLabel ?? 'vs yesterday'}</span>
      </div>
    </div>
  );
}

// ─── Span Waterfall ───────────────────────────────────────────────────────────

function SpanWaterfall({ trace }: { trace: Trace }) {
  const totalMs = trace.durationS * 1000;
  const rowH = 28;
  const labelW = 180;
  const barAreaW = 320;
  const metaW = 60;
  const svgW = labelW + barAreaW + metaW;
  const svgH = trace.spans.length * rowH + 8;

  return (
    <svg
      width="100%"
      viewBox={`0 0 ${svgW} ${svgH}`}
      style={{ display: 'block', overflow: 'visible' }}
    >
      {trace.spans.map((span, i) => {
        const y = i * rowH + 4;
        const startX = totalMs > 0 ? (span.startOffsetMs / totalMs) * barAreaW : 0;
        const durMs = span.durationMs > 0 ? span.durationMs : 80;
        const barW = Math.max(4, totalMs > 0 ? (durMs / totalMs) * barAreaW : 8);
        const color = SPAN_TYPE_COLOR[span.type] ?? 'var(--color-primary)';

        return (
          <g key={span.id}>
            {/* Label */}
            <text
              x={labelW - 8}
              y={y + rowH / 2 + 4}
              textAnchor="end"
              fontSize={11}
              fill="var(--color-text-secondary)"
              style={{ fontFamily: 'monospace' }}
            >
              {span.name.length > 24 ? span.name.slice(0, 22) + '…' : span.name}
            </text>
            {/* Track */}
            <rect
              x={labelW}
              y={y + 8}
              width={barAreaW}
              height={rowH - 16}
              rx={3}
              fill="var(--color-bg-muted)"
            />
            {/* Bar */}
            <rect
              x={labelW + startX}
              y={y + 8}
              width={barW}
              height={rowH - 16}
              rx={3}
              fill={color}
              opacity={span.status === 'running' ? 0.6 : 1}
            />
            {/* Duration label */}
            <text
              x={labelW + barAreaW + 8}
              y={y + rowH / 2 + 4}
              fontSize={10}
              fill="var(--color-text-muted)"
            >
              {span.durationMs > 0 ? `${span.durationMs}ms` : '…'}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

// ─── Trace Detail Panel ───────────────────────────────────────────────────────

function TraceDetailPanel({ traceId, onClose }: { traceId: string; onClose: () => void }) {
  const trace = getTraceById(traceId);
  if (!trace) return null;

  return (
    <div
      style={{
        width: '40%',
        minWidth: 360,
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
        borderLeft: '1px solid var(--color-border-default)',
        background: 'var(--color-bg-panel)',
        overflowY: 'auto',
      }}
    >
      {/* Panel header */}
      <div
        style={{
          padding: '16px 20px',
          borderBottom: '1px solid var(--color-border-default)',
          flexShrink: 0,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-text-primary)', fontFamily: 'monospace' }}>
              Trace: {trace.id}
            </span>
            <span
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 4,
                padding: '2px 8px', borderRadius: 999, fontSize: 11, fontWeight: 600,
                background: STATUS_BG[trace.status],
                color: STATUS_COLOR[trace.status],
              }}
            >
              <RiCircleFill size={5} />
              {trace.status.charAt(0).toUpperCase() + trace.status.slice(1)}
            </span>
          </div>
          <p style={{ margin: 0, fontSize: 12, color: 'var(--color-text-muted)' }}>
            Duration {trace.durationS}s · Total Spans {trace.totalSpans} · Started {trace.startTime}
          </p>
        </div>
        <button
          onClick={onClose}
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            width: 28, height: 28,
            border: '1px solid var(--color-border-muted)',
            borderRadius: 'var(--radius-md)',
            background: 'transparent',
            color: 'var(--color-text-muted)',
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          <RiCloseLine size={16} />
        </button>
      </div>

      {/* Waterfall section */}
      <div style={{ padding: '16px 20px', flex: 1 }}>
        <p style={{ margin: '0 0 12px', fontSize: 13, fontWeight: 600, color: 'var(--color-text-primary)' }}>
          Span Waterfall
        </p>

        {/* Legend */}
        <div style={{ display: 'flex', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
          {(['llm', 'tool', 'agent', 'retry'] as const).map((type) => (
            <div key={type} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <div style={{ width: 10, height: 10, borderRadius: 2, background: SPAN_TYPE_COLOR[type] }} />
              <span style={{ fontSize: 11, color: 'var(--color-text-muted)', textTransform: 'capitalize' }}>{type}</span>
            </div>
          ))}
        </div>

        <SpanWaterfall trace={trace} />

        <button
          style={{
            marginTop: 20,
            display: 'inline-flex', alignItems: 'center', gap: 6,
            padding: '8px 16px',
            border: '1px solid var(--color-primary)',
            borderRadius: 'var(--radius-md)',
            background: 'transparent',
            color: 'var(--color-primary)',
            fontSize: 'var(--font-size-body-sm)',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          View full trace
        </button>
      </div>
    </div>
  );
}

// ─── Main View ────────────────────────────────────────────────────────────────

export default function ObservabilityTracesView() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [agentFilter, setAgentFilter] = useState('');
  const [envFilter, setEnvFilter] = useState('');
  const [selectedTraceId, setSelectedTraceId] = useState<string | null>(null);

  const allAgents = Array.from(new Set(MOCK_TRACES.map((t) => t.agent)));

  const filtered = MOCK_TRACES.filter((t) => {
    if (search && !t.id.includes(search) && !t.agent.toLowerCase().includes(search.toLowerCase())) return false;
    if (statusFilter && t.status !== statusFilter.toLowerCase()) return false;
    if (agentFilter && t.agent !== agentFilter) return false;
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
          Traces
        </h2>
        <p style={{ margin: '4px 0 16px', fontSize: 13, color: 'var(--color-text-muted)' }}>
          Explore and analyze traces to understand the flow of your AI applications
        </p>
      </div>

      {/* KPI Cards */}
      <div style={{ display: 'flex', gap: 12, padding: '0 24px 16px', flexShrink: 0 }}>
        <KpiCard label="Total Traces" value="128.7K" delta="+18.6%" deltaGood={true} />
        <KpiCard label="Success Rate" value="96.28%" delta="+2.45%" deltaGood={true} />
        <KpiCard label="Error Rate" value="3.72%" delta="+1.22%" deltaGood={false} />
        <KpiCard label="Avg Duration" value="2.34s" delta="-0.45s" deltaLabel="vs yesterday" deltaGood={false} />
        <KpiCard label="P95 Duration" value="6.21s" delta="-0.78s" deltaLabel="vs yesterday" deltaGood={false} />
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
            placeholder="Search traces..."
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
        <FilterDropdown label="All Status" options={['Success', 'Error', 'Running']} value={statusFilter} onChange={setStatusFilter} />
        <FilterDropdown label="All Agents" options={allAgents} value={agentFilter} onChange={setAgentFilter} />
        <FilterDropdown label="All Environments" options={['Production', 'Staging', 'Development']} value={envFilter} onChange={setEnvFilter} />
        <span style={{ fontSize: 12, color: 'var(--color-text-muted)', padding: '6px 8px', border: '1px solid var(--color-border-default)', borderRadius: 'var(--radius-md)', background: 'var(--color-bg-panel)', whiteSpace: 'nowrap' }}>
          May 12, 12:00 AM – May 13, 12:00 AM
        </span>
        <button style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 10px', border: '1px solid var(--color-border-default)', borderRadius: 'var(--radius-md)', background: 'var(--color-bg-panel)', color: 'var(--color-text-secondary)', fontSize: 'var(--font-size-body-sm)', cursor: 'pointer' }}>
          <RiFilterLine size={13} />
          Filters
        </button>
        <button style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 10px', border: '1px solid var(--color-border-default)', borderRadius: 'var(--radius-md)', background: 'var(--color-bg-panel)', color: 'var(--color-text-secondary)', fontSize: 'var(--font-size-body-sm)', cursor: 'pointer' }}>
          <RiLayoutColumnLine size={13} />
          Columns
        </button>
      </div>

      {/* Content area: table + optional detail panel */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden', minHeight: 0 }}>
        {/* Table */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '0 24px 24px', minWidth: 0 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr>
                <th style={thStyle}>Trace ID</th>
                <th style={thStyle}>Agent</th>
                <th style={thStyle}>Status</th>
                <th style={thStyle}>Start Time</th>
                <th style={thStyle}>Duration</th>
                <th style={thStyle}>Total Spans</th>
                <th style={thStyle}>Input Tokens</th>
                <th style={thStyle}>Output Tokens</th>
                <th style={thStyle}>Cost</th>
                <th style={{ ...thStyle, textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((trace) => {
                const isSelected = selectedTraceId === trace.id;
                return (
                  <tr
                    key={trace.id}
                    onClick={() => setSelectedTraceId(isSelected ? null : trace.id)}
                    style={{
                      cursor: 'pointer',
                      background: isSelected ? 'var(--color-bg-hover)' : 'transparent',
                      transition: 'background 0.1s',
                    }}
                    onMouseEnter={(e) => { if (!isSelected) (e.currentTarget as HTMLTableRowElement).style.background = 'var(--color-bg-hover)'; }}
                    onMouseLeave={(e) => { if (!isSelected) (e.currentTarget as HTMLTableRowElement).style.background = 'transparent'; }}
                  >
                    <td style={tdStyle}>
                      <span style={{ fontFamily: 'monospace', fontSize: 12, color: 'var(--color-text-secondary)' }}>
                        {trace.id}
                      </span>
                    </td>
                    <td style={tdStyle}>
                      <span style={{ color: 'var(--color-text-primary)', fontWeight: 500 }}>{trace.agent}</span>
                    </td>
                    <td style={tdStyle}>
                      <span
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: 4,
                          padding: '2px 8px', borderRadius: 999, fontSize: 12, fontWeight: 600,
                          background: STATUS_BG[trace.status],
                          color: STATUS_COLOR[trace.status],
                        }}
                      >
                        <RiCircleFill size={5} />
                        {trace.status.charAt(0).toUpperCase() + trace.status.slice(1)}
                      </span>
                    </td>
                    <td style={{ ...tdStyle, color: 'var(--color-text-secondary)', whiteSpace: 'nowrap' }}>{trace.startTime}</td>
                    <td style={{ ...tdStyle, color: 'var(--color-text-primary)', fontWeight: 500 }}>{trace.durationS}s</td>
                    <td style={{ ...tdStyle, color: 'var(--color-text-secondary)' }}>{trace.totalSpans}</td>
                    <td style={{ ...tdStyle, color: 'var(--color-text-secondary)' }}>{trace.inputTokens.toLocaleString()}</td>
                    <td style={{ ...tdStyle, color: 'var(--color-text-secondary)' }}>{trace.outputTokens.toLocaleString()}</td>
                    <td style={{ ...tdStyle, color: 'var(--color-text-secondary)', fontFamily: 'monospace', fontSize: 12 }}>
                      ${trace.cost.toFixed(4)}
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4, justifyContent: 'center' }} onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={(e) => { e.stopPropagation(); setSelectedTraceId(trace.id); }}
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
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Detail Panel */}
        {selectedTraceId && (
          <TraceDetailPanel
            traceId={selectedTraceId}
            onClose={() => setSelectedTraceId(null)}
          />
        )}
      </div>
    </div>
  );
}
