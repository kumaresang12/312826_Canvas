import React, { useState, useRef, useEffect } from 'react';
import {
  RiArrowDownSLine,
  RiArrowUpLine,
  RiArrowDownLine,
  RiSearchLine,
} from 'react-icons/ri';

import { LATENCY_OVER_TIME, LATENCY_DISTRIBUTION, LATENCY_BY_AGENT } from '../../../mocks/controlPlane/mockLatency';
import LineChart from '../shared/charts/LineChart';
import BarChart from '../shared/charts/BarChart';
import InlineBarList from '../shared/InlineBarList';

// ─── Agent bar colors ─────────────────────────────────────────────────────────

const AGENT_COLORS = [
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

// ─── Main View ────────────────────────────────────────────────────────────────

export default function ObservabilityLatencyView() {
  const [search, setSearch] = useState('');
  const [agentFilter, setAgentFilter] = useState('');
  const [envFilter, setEnvFilter] = useState('');

  const allAgents = LATENCY_BY_AGENT.map((a) => a.agent);

  const hours = LATENCY_OVER_TIME.map((d) => d.hour);
  const p50 = LATENCY_OVER_TIME.map((d) => d.p50);
  const p95 = LATENCY_OVER_TIME.map((d) => d.p95);
  const p99 = LATENCY_OVER_TIME.map((d) => d.p99);

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Header */}
      <div style={{ padding: '20px 24px 0', flexShrink: 0 }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: 'var(--color-text-primary)' }}>
          Latency
        </h2>
        <p style={{ margin: '4px 0 16px', fontSize: 13, color: 'var(--color-text-muted)' }}>
          Monitor and analyze latency performance across your AI applications
        </p>
      </div>

      {/* KPI Cards */}
      <div style={{ display: 'flex', gap: 12, padding: '0 24px 16px', flexShrink: 0 }}>
        <KpiCard label="Avg Latency (p50)" value="2.34s" delta="-0.45s" deltaGood={false} />
        <KpiCard label="P95 Latency" value="6.21s" delta="-0.78s" deltaGood={false} />
        <KpiCard label="P99 Latency" value="12.42s" delta="-1.32s" deltaGood={false} />
        <KpiCard label="Slow Traces (>10s)" value="342" delta="-15.6%" deltaGood={false} />
        <KpiCard label="Timeouts" value="28" delta="+22.3%" deltaGood={false} />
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
            placeholder="Search..."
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
        <FilterDropdown label="All Agents" options={allAgents} value={agentFilter} onChange={setAgentFilter} />
        <FilterDropdown label="All Environments" options={['Production', 'Staging', 'Development']} value={envFilter} onChange={setEnvFilter} />
        <span style={{ fontSize: 12, color: 'var(--color-text-muted)', padding: '6px 8px', border: '1px solid var(--color-border-default)', borderRadius: 'var(--radius-md)', background: 'var(--color-bg-panel)', whiteSpace: 'nowrap' }}>
          May 12, 12:00 AM – May 13, 12:00 AM
        </span>
      </div>

      {/* Charts area */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px 24px', display: 'flex', flexDirection: 'column', gap: 20 }}>

        {/* Latency Over Time — full width */}
        <div
          style={{
            background: 'var(--color-bg-panel)',
            border: '1px solid var(--color-border-default)',
            borderRadius: 8,
            padding: '16px 20px',
          }}
        >
          <p style={{ margin: '0 0 12px', fontSize: 13, fontWeight: 700, color: 'var(--color-text-primary)' }}>
            Latency Over Time
          </p>
          <LineChart
            xData={hours}
            series={[
              { name: 'p50', data: p50, color: 'var(--color-primary)' },
              { name: 'p95', data: p95, color: 'var(--color-warning)' },
              { name: 'p99', data: p99, color: 'var(--color-danger)' },
            ]}
            height={220}
            showLegend
            yAxisFormatter={(v) => `${v}s`}
          />
        </div>

        {/* Two-column row: Distribution + By Agent */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>

          {/* Latency Distribution */}
          <div
            style={{
              background: 'var(--color-bg-panel)',
              border: '1px solid var(--color-border-default)',
              borderRadius: 8,
              padding: '16px 20px',
            }}
          >
            <p style={{ margin: '0 0 12px', fontSize: 13, fontWeight: 700, color: 'var(--color-text-primary)' }}>
              Latency Distribution (All Traces)
            </p>
            <BarChart
              xData={LATENCY_DISTRIBUTION.map((d) => d.bucket)}
              series={[{
                name: 'Count',
                data: LATENCY_DISTRIBUTION.map((d) => d.count),
                color: 'var(--color-primary)',
              }]}
              height={200}
            />
          </div>

          {/* Latency by Agent (p95) */}
          <div
            style={{
              background: 'var(--color-bg-panel)',
              border: '1px solid var(--color-border-default)',
              borderRadius: 8,
              padding: '16px 20px',
            }}
          >
            <p style={{ margin: '0 0 16px', fontSize: 13, fontWeight: 700, color: 'var(--color-text-primary)' }}>
              Latency by Agent (p95)
            </p>
            <InlineBarList
              items={LATENCY_BY_AGENT.map((item, i) => ({
                label: item.agent,
                value: item.p95Ms,
                displayValue: (item.p95Ms / 1000).toFixed(2) + 's',
                color: AGENT_COLORS[i % AGENT_COLORS.length],
              }))}
            />
          </div>

        </div>
      </div>
    </div>
  );
}
