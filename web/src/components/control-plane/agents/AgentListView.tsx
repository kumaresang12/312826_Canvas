import React, { useState, useRef, useEffect } from 'react';
import {
  RiAddLine,
  RiArrowDownSLine,
  RiCircleFill,
  RiLayoutColumnLine,
  RiMoreLine,
  RiRobotLine,
  RiSearchLine,
} from 'react-icons/ri';

import type { Agent, AgentStatus } from '../../../mocks/controlPlane/mockAgents';
import { MOCK_AGENTS } from '../../../mocks/controlPlane/mockAgents';
import Sparkline from '../shared/Sparkline';

// ─── Status helpers ───────────────────────────────────────────────────────────

const STATUS_COLOR: Record<AgentStatus, string> = {
  healthy:   'var(--color-success)',
  warning:   'var(--color-warning)',
  unhealthy: 'var(--color-danger)',
  idle:      'var(--color-text-muted)',
};

const STATUS_BG: Record<AgentStatus, string> = {
  healthy:   'var(--color-success-light)',
  warning:   'var(--color-warning-light)',
  unhealthy: 'var(--color-danger-light)',
  idle:      'var(--color-bg-muted)',
};

const STATUS_LABEL: Record<AgentStatus, string> = {
  healthy:   'Healthy',
  warning:   'Warning',
  unhealthy: 'Error',
  idle:      'Idle',
};

// ─── Format helpers ───────────────────────────────────────────────────────────

function formatTokens(n: number): string {
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return String(n);
}

function formatCost(n: number): string {
  if (n >= 1000) return `$${n.toLocaleString()}`;
  return `$${n.toFixed(0)}`;
}

function formatLatency(ms: number): string {
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)}s`;
  return `${ms}ms`;
}

// ─── Row action menu ──────────────────────────────────────────────────────────

function RowMenu({ onSelect }: { onSelect: (action: string) => void }) {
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

  const items = ['View Details', 'View Traces', 'Compare', 'Disable'];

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
          transition: 'border-color var(--transition-fast), color var(--transition-fast)',
        }}
        onMouseEnter={(e) => {
          (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--color-border-default)';
          (e.currentTarget as HTMLButtonElement).style.color = 'var(--color-text-secondary)';
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--color-border-muted)';
          (e.currentTarget as HTMLButtonElement).style.color = 'var(--color-text-muted)';
        }}
      >
        <RiMoreLine size={14} />
      </button>
      {open && (
        <div
          style={{
            position: 'absolute',
            top: 32,
            right: 0,
            zIndex: 100,
            background: 'var(--color-bg-white)',
            border: '1px solid var(--color-border-default)',
            borderRadius: 'var(--radius-md)',
            boxShadow: '0 4px 16px rgba(0,0,0,0.10)',
            minWidth: 140,
            overflow: 'hidden',
          }}
        >
          {items.map((item) => (
            <button
              key={item}
              onClick={(e) => {
                e.stopPropagation();
                onSelect(item);
                setOpen(false);
              }}
              style={{
                display: 'block',
                width: '100%',
                padding: '8px 14px',
                border: 'none',
                background: 'transparent',
                textAlign: 'left',
                fontSize: 'var(--font-size-body-sm)',
                color: item === 'Disable' ? 'var(--color-danger)' : 'var(--color-text-primary)',
                cursor: 'pointer',
                transition: 'background var(--transition-fast)',
              }}
              onMouseEnter={(e) => ((e.currentTarget as HTMLButtonElement).style.background = 'var(--color-bg-muted)')}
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

// ─── Filter dropdown ──────────────────────────────────────────────────────────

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
          background: 'var(--color-bg-white)',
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
            zIndex: 100,
            background: 'var(--color-bg-white)',
            border: '1px solid var(--color-border-default)',
            borderRadius: 'var(--radius-md)',
            boxShadow: '0 4px 16px rgba(0,0,0,0.10)',
            minWidth: 150,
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
                background: (i === 0 ? value === '' : value === opt) ? 'var(--color-bg-muted)' : 'transparent',
                textAlign: 'left',
                fontSize: 'var(--font-size-body-sm)',
                color: 'var(--color-text-primary)',
                cursor: 'pointer',
                transition: 'background var(--transition-fast)',
              }}
              onMouseEnter={(e) => ((e.currentTarget as HTMLButtonElement).style.background = 'var(--color-bg-muted)')}
              onMouseLeave={(e) => ((e.currentTarget as HTMLButtonElement).style.background = (i === 0 ? value === '' : value === opt) ? 'var(--color-bg-muted)' : 'transparent')}
            >
              {opt}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Table header + row grid ──────────────────────────────────────────────────

const GRID = 'minmax(160px, 2fr) 100px 110px 100px 100px 110px 100px 90px 120px 44px';

const COL_HEADERS = [
  'Agent Name', 'Type', 'Status', 'Success Rate',
  'Latency (p50)', 'Cost (24h)', 'Tokens (24h)', 'Trend', 'Updated', '',
];

// ─── Agent row ────────────────────────────────────────────────────────────────

function AgentRow({ agent, onClick }: { agent: Agent; onClick: () => void }) {
  const [hovered, setHovered] = useState(false);

  const sparkColor = agent.status === 'healthy'
    ? 'var(--color-success)'
    : agent.status === 'warning'
    ? 'var(--color-warning)'
    : 'var(--color-danger)';

  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'grid',
        gridTemplateColumns: GRID,
        alignItems: 'center',
        gap: 'var(--spacing-16)',
        padding: '12px var(--spacing-20)',
        borderBottom: '1px solid var(--color-border-muted)',
        background: hovered ? 'var(--color-bg-muted)' : 'transparent',
        cursor: 'pointer',
        transition: 'background var(--transition-fast)',
        minWidth: 900,
      }}
    >
      {/* Agent Name */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, overflow: 'hidden' }}>
        <span
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            width: 34, height: 34, minWidth: 34, borderRadius: 'var(--radius-md)',
            background: STATUS_BG[agent.status],
            color: STATUS_COLOR[agent.status],
            flexShrink: 0,
          }}
        >
          <RiRobotLine size={15} />
        </span>
        <div style={{ minWidth: 0, flex: 1, overflow: 'hidden' }}>
          <p style={{ margin: 0, fontSize: 'var(--font-size-body-sm)', fontWeight: 600, color: 'var(--color-text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {agent.name}
          </p>
          <p style={{ margin: '1px 0 0', fontSize: 11, color: 'var(--color-text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {agent.description.slice(0, 55)}{agent.description.length > 55 ? '…' : ''}
          </p>
        </div>
      </div>

      {/* Type */}
      <span style={{ fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-secondary)' }}>
        {agent.type}
      </span>

      {/* Status badge */}
      <span
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 4,
          padding: '3px 9px',
          borderRadius: 'var(--radius-full)',
          background: STATUS_BG[agent.status],
          color: STATUS_COLOR[agent.status],
          fontSize: 11, fontWeight: 600,
          width: 'fit-content',
        }}
      >
        <RiCircleFill size={5} />
        {STATUS_LABEL[agent.status]}
      </span>

      {/* Success rate */}
      <span style={{ fontSize: 'var(--font-size-body-sm)', fontWeight: 600, color: 'var(--color-text-primary)' }}>
        {agent.successRate.toFixed(1)}%
      </span>

      {/* Latency p50 */}
      <span style={{ fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-secondary)' }}>
        {formatLatency(agent.latencyP50Ms)}
      </span>

      {/* Cost 24h */}
      <span style={{ fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-secondary)' }}>
        {formatCost(agent.totalCost24h)}
      </span>

      {/* Tokens 24h */}
      <span style={{ fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-secondary)' }}>
        {formatTokens(agent.totalTokens24h)}
      </span>

      {/* Trend sparkline */}
      <Sparkline data={agent.trendSparkline} color={sparkColor} />

      {/* Updated */}
      <span style={{ fontSize: 11, color: 'var(--color-text-muted)', whiteSpace: 'nowrap' }}>
        {agent.lastUpdatedAt}
      </span>

      {/* Actions */}
      <div onClick={(e) => e.stopPropagation()}>
        <RowMenu onSelect={() => {}} />
      </div>
    </div>
  );
}

// ─── Main view ────────────────────────────────────────────────────────────────

interface AgentListViewProps {
  onSelectAgent: (id: string) => void;
}

export default function AgentListView({ onSelectAgent }: AgentListViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [envFilter, setEnvFilter] = useState('');

  const allTypes = Array.from(new Set(MOCK_AGENTS.map((a) => a.type)));
  const allEnvs  = Array.from(new Set(MOCK_AGENTS.map((a) => a.environment)));

  const filtered = MOCK_AGENTS.filter((a) => {
    if (search && !a.name.toLowerCase().includes(search.toLowerCase())) return false;
    if (statusFilter) {
      const statusLabel = STATUS_LABEL[a.status];
      if (statusFilter !== statusLabel) return false;
    }
    if (typeFilter && a.type !== typeFilter) return false;
    if (envFilter && a.environment !== envFilter) return false;
    return true;
  });

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minHeight: 0 }}>

      {/* ── Page header ──────────────────────────────────────── */}
      <div
        style={{
          padding: 'var(--spacing-16) var(--spacing-20)',
          borderBottom: '1px solid var(--color-border-default)',
          background: 'var(--color-bg-default)',
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 'var(--spacing-16)',
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: 'var(--color-text-primary)', lineHeight: 1.3 }}>
            Agents
          </h2>
          <p style={{ margin: '2px 0 0', fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-muted)' }}>
            Monitor and manage all your AI agents
          </p>
        </div>

        <button
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 5,
            padding: '8px 14px',
            border: 'none',
            borderRadius: 'var(--radius-md)',
            background: 'var(--color-primary)',
            color: 'var(--color-white)',
            fontSize: 'var(--font-size-body-sm)',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <RiAddLine size={14} />
          Add Agent
        </button>
      </div>

      {/* ── Filter bar ───────────────────────────────────────── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '10px var(--spacing-20)',
          borderBottom: '1px solid var(--color-border-default)',
          background: 'var(--color-bg-default)',
          flexShrink: 0,
          flexWrap: 'wrap',
        }}
      >
        {/* Search */}
        <div style={{ position: 'relative', flex: '0 0 220px' }}>
          <RiSearchLine
            size={13}
            style={{
              position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)',
              color: 'var(--color-text-muted)', pointerEvents: 'none',
            }}
          />
          <input
            type="text"
            placeholder="Search agents..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              width: '100%',
              paddingLeft: 28, paddingRight: 8, paddingTop: 6, paddingBottom: 6,
              border: '1px solid var(--color-border-default)',
              borderRadius: 'var(--radius-md)',
              background: 'var(--color-bg-white)',
              color: 'var(--color-text-primary)',
              fontSize: 'var(--font-size-body-sm)',
              outline: 'none',
              boxSizing: 'border-box',
            }}
          />
        </div>

        <FilterDropdown
          label="All Status"
          options={['Healthy', 'Warning', 'Error', 'Idle']}
          value={statusFilter}
          onChange={setStatusFilter}
        />
        <FilterDropdown
          label="All Types"
          options={allTypes}
          value={typeFilter}
          onChange={setTypeFilter}
        />
        <FilterDropdown
          label="All Environments"
          options={allEnvs}
          value={envFilter}
          onChange={setEnvFilter}
        />

        <div style={{ marginLeft: 'auto' }}>
          <button
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 5,
              padding: '6px 10px',
              border: '1px solid var(--color-border-default)',
              borderRadius: 'var(--radius-md)',
              background: 'var(--color-bg-white)',
              color: 'var(--color-text-secondary)',
              fontSize: 'var(--font-size-body-sm)',
              cursor: 'pointer',
            }}
          >
            <RiLayoutColumnLine size={13} />
            Columns
          </button>
        </div>
      </div>

      {/* ── Table (horizontally scrollable so columns never crush) ── */}
      <div style={{ flex: 1, overflowY: 'auto', overflowX: 'auto', minWidth: 0 }}>
        {/* Table header */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: GRID,
            gap: 'var(--spacing-16)',
            padding: '8px var(--spacing-20)',
            borderBottom: '1px solid var(--color-border-default)',
            background: 'var(--color-bg-muted)',
            position: 'sticky',
            top: 0,
            zIndex: 1,
            minWidth: 900,
          }}
        >
          {COL_HEADERS.map((h, i) => (
            <span
              key={i}
              style={{
                fontSize: 10, fontWeight: 700,
                color: 'var(--color-text-muted)',
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
              }}
            >
              {h}
            </span>
          ))}
        </div>

        {/* Rows */}
        {filtered.length === 0 ? (
          <div style={{ padding: 'var(--spacing-32)', textAlign: 'center' }}>
            <p style={{ margin: 0, color: 'var(--color-text-muted)', fontSize: 'var(--font-size-body-sm)' }}>
              No agents match the current filters.
            </p>
          </div>
        ) : (
          filtered.map((agent) => (
            <AgentRow
              key={agent.id}
              agent={agent}
              onClick={() => onSelectAgent(agent.id)}
            />
          ))
        )}
      </div>
    </div>
  );
}
