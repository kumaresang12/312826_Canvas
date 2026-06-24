import React, { useState } from 'react';
import {
  RiArrowDownSLine,
  RiArrowLeftLine,
  RiArrowUpSLine,
  RiCircleFill,
  RiErrorWarningLine,
  RiInformationLine,
  RiRobotLine,
} from 'react-icons/ri';

import type { AgentStatus } from '../../../mocks/controlPlane/mockAgents';
import { getAgentById } from '../../../mocks/controlPlane/mockAgents';
import AreaChart from '../shared/charts/AreaChart';
import DonutChart from '../shared/charts/DonutChart';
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

// ─── KPI card ─────────────────────────────────────────────────────────────────

interface KpiCardProps {
  label: string;
  value: string;
  delta: number;
  invertColor?: boolean;
  sparkData: number[];
  sparkColor: string;
  vsLabel?: string;
}

function KpiCard({ label, value, delta, invertColor, sparkData, sparkColor, vsLabel = 'vs yesterday' }: KpiCardProps) {
  const isUp = delta > 0;
  const isGood = invertColor ? !isUp : isUp;
  const trendColor = delta === 0
    ? 'var(--color-text-muted)'
    : isGood ? 'var(--color-success)' : 'var(--color-danger)';

  return (
    <div
      style={{
        flex: '1 1 160px',
        minWidth: 160,
        padding: '14px 16px',
        background: 'var(--color-bg-panel)',
        border: '1px solid var(--color-border-default)',
        borderRadius: 'var(--radius-lg)',
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        overflow: 'hidden',
      }}
    >
      <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
        {label}
      </span>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 }}>
        <div>
          <p style={{ margin: 0, fontSize: '1.4rem', fontWeight: 700, color: 'var(--color-text-primary)', lineHeight: 1.1, letterSpacing: '-0.02em' }}>
            {value}
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 3, marginTop: 4 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 1, fontSize: 11, fontWeight: 600, color: trendColor }}>
              {delta > 0 ? <RiArrowUpSLine size={12} /> : delta < 0 ? <RiArrowDownSLine size={12} /> : null}
              {Math.abs(delta).toFixed(1)}%
            </span>
            <span style={{ fontSize: 10, color: 'var(--color-text-muted)' }}>{vsLabel}</span>
          </div>
        </div>
        <span style={{ flexShrink: 0, overflow: 'hidden', display: 'flex', alignItems: 'flex-end' }}>
          <Sparkline data={sparkData} color={sparkColor} width={60} />
        </span>
      </div>
    </div>
  );
}

// ─── Activity timeline dot ────────────────────────────────────────────────────

const ACTIVITY_DOT: Record<string, string> = {
  success: 'var(--color-success)',
  warning: 'var(--color-warning)',
  error:   'var(--color-danger)',
  slow:    'var(--color-warning)',
};

// ─── Severity colors ──────────────────────────────────────────────────────────

const SEVERITY_COLOR: Record<string, string> = {
  critical: 'var(--color-danger)',
  high:     'var(--color-warning)',
  medium:   'var(--color-info)',
};

const SEVERITY_BG: Record<string, string> = {
  critical: 'var(--color-danger-light)',
  high:     'var(--color-warning-light)',
  medium:   'var(--color-info-light)',
};

// ─── Tabs ─────────────────────────────────────────────────────────────────────

type DetailTab = 'Overview' | 'Traces' | 'Tool Calls' | 'Performance' | 'Prompts' | 'Evaluations' | 'Settings';

const TABS: DetailTab[] = ['Overview', 'Traces', 'Tool Calls', 'Performance', 'Prompts', 'Evaluations', 'Settings'];

// ─── Donut chart colors ───────────────────────────────────────────────────────

const DONUT_COLORS = [
  'var(--color-teal)',
  'var(--color-primary)',
  'var(--color-warning)',
  'var(--color-success)',
  'var(--color-accent-orange)',
];

// ─── Main component ───────────────────────────────────────────────────────────

interface AgentDetailViewProps {
  agentId: string;
  onBack: () => void;
}

export default function AgentDetailView({ agentId, onBack }: AgentDetailViewProps) {
  const [activeTab, setActiveTab] = useState<DetailTab>('Overview');
  const agent = getAgentById(agentId);

  if (!agent) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <p style={{ color: 'var(--color-text-secondary)', fontSize: 'var(--font-size-body-sm)' }}>
          Agent not found: {agentId}
        </p>
      </div>
    );
  }

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minHeight: 0 }}>

      {/* ── Page header ──────────────────────────────────────── */}
      <div
        style={{
          padding: '0 var(--spacing-20)',
          height: 56,
          borderBottom: '1px solid var(--color-border-default)',
          background: 'var(--color-bg-default)',
          display: 'flex',
          alignItems: 'center',
          gap: 'var(--spacing-12)',
          flexShrink: 0,
        }}
      >
        {/* Back button */}
        <button
          onClick={onBack}
          style={{
            display: 'flex', alignItems: 'center', gap: 5,
            padding: '5px 10px',
            border: '1px solid var(--color-border-default)',
            borderRadius: 'var(--radius-md)',
            background: 'transparent',
            color: 'var(--color-text-secondary)',
            fontSize: 'var(--font-size-body-sm)',
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          <RiArrowLeftLine size={13} />
          Back to Agents
        </button>

        {/* Agent icon + name + status */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
          <span
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              width: 30, height: 30, borderRadius: 'var(--radius-md)',
              background: STATUS_BG[agent.status],
              color: STATUS_COLOR[agent.status],
              flexShrink: 0,
            }}
          >
            <RiRobotLine size={14} />
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <p style={{ margin: 0, fontSize: 'var(--font-size-body-sm)', fontWeight: 700, color: 'var(--color-text-primary)', whiteSpace: 'nowrap' }}>
                {agent.name}
              </p>
              <span
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 4,
                  padding: '2px 8px',
                  borderRadius: 'var(--radius-full)',
                  background: STATUS_BG[agent.status],
                  color: STATUS_COLOR[agent.status],
                  fontSize: 10, fontWeight: 600,
                }}
              >
                <RiCircleFill size={5} />
                {STATUS_LABEL[agent.status]}
              </span>
            </div>
            <p style={{ margin: 0, fontSize: 11, color: 'var(--color-text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {agent.description}
            </p>
          </div>
        </div>

        {/* Time picker + Compare + Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <button
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 4,
              padding: '5px 10px',
              border: '1px solid var(--color-border-default)',
              borderRadius: 'var(--radius-md)',
              background: 'var(--color-bg-white)',
              color: 'var(--color-text-secondary)',
              fontSize: 'var(--font-size-body-sm)',
              cursor: 'pointer',
            }}
          >
            Last 24 hours
            <RiArrowDownSLine size={13} />
          </button>
          <button
            style={{
              padding: '5px 12px',
              border: '1px solid var(--color-border-default)',
              borderRadius: 'var(--radius-md)',
              background: 'transparent',
              color: 'var(--color-text-secondary)',
              fontSize: 'var(--font-size-body-sm)',
              cursor: 'pointer',
            }}
          >
            Compare
          </button>
          <button
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 4,
              padding: '5px 12px',
              border: 'none',
              borderRadius: 'var(--radius-md)',
              background: 'var(--color-primary)',
              color: 'var(--color-white)',
              fontSize: 'var(--font-size-body-sm)',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            + Actions
            <RiArrowDownSLine size={13} />
          </button>
        </div>
      </div>

      {/* ── Tabs ─────────────────────────────────────────────── */}
      <div
        style={{
          display: 'flex',
          borderBottom: '1px solid var(--color-border-default)',
          background: 'var(--color-bg-default)',
          flexShrink: 0,
          overflowX: 'auto',
        }}
      >
        {TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            style={{
              padding: '10px 16px',
              border: 'none',
              borderBottom: activeTab === tab ? '2px solid var(--color-primary)' : '2px solid transparent',
              background: 'transparent',
              color: activeTab === tab ? 'var(--color-text-primary)' : 'var(--color-text-secondary)',
              fontSize: 'var(--font-size-body-sm)',
              fontWeight: activeTab === tab ? 600 : 400,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              transition: 'color var(--transition-fast)',
            }}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* ── Scrollable body ───────────────────────────────────── */}
      <div style={{ flex: 1, overflowY: 'auto', minHeight: 0, background: 'var(--color-bg-muted)' }}>

        {/* Non-overview tabs placeholder */}
        {activeTab !== 'Overview' && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 300 }}>
            <p style={{ color: 'var(--color-text-muted)', fontSize: 'var(--font-size-body-sm)' }}>
              {activeTab} — Coming soon
            </p>
          </div>
        )}

        {activeTab === 'Overview' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--spacing-16)', paddingBottom: 'var(--spacing-20)', width: '100%', minWidth: 0, overflow: 'hidden' }}>

            {/* ── KPI row — constrained width so overflowX: auto kicks in ── */}
            <div style={{
              display: 'flex', gap: 10,
              overflowX: 'auto',
              width: '100%',
              minWidth: 0,
              boxSizing: 'border-box',
              padding: 'var(--spacing-20) var(--spacing-20) 4px',
              flexShrink: 0,
            }}>
              <KpiCard
                label="Success Rate"
                value={`${agent.successRate.toFixed(1)}%`}
                delta={agent.successRateDelta}
                sparkData={agent.trendSparkline}
                sparkColor="var(--color-success)"
              />
              <KpiCard
                label="Avg Latency p50"
                value={formatLatency(agent.latencyP50Ms)}
                delta={agent.latencyDelta}
                invertColor
                sparkData={agent.trendSparkline.map((v) => 100 - v * 0.3)}
                sparkColor="var(--color-warning)"
              />
              <KpiCard
                label="Total Cost"
                value={formatCost(agent.totalCost24h)}
                delta={agent.costDelta}
                invertColor
                sparkData={agent.requestVolume.filter((_, i) => i % 2 === 0)}
                sparkColor="var(--color-accent-gold)"
              />
              <KpiCard
                label="Total Tokens"
                value={formatTokens(agent.totalTokens24h)}
                delta={agent.successRateDelta * 1.5}
                sparkData={agent.trendSparkline}
                sparkColor="#8b5cf6"
              />
              <KpiCard
                label="Error Rate"
                value={`${agent.errorRate.toFixed(1)}%`}
                delta={agent.errorRateDelta}
                invertColor
                sparkData={agent.trendSparkline.map((v) => 100 - v)}
                sparkColor="var(--color-danger)"
              />
              <KpiCard
                label="Total Requests"
                value={agent.totalRequests24h.toLocaleString()}
                delta={agent.successRateDelta * 0.8}
                sparkData={agent.requestVolume.filter((_, i) => i % 2 === 0)}
                sparkColor="var(--color-info)"
              />
            </div>

            {/* ── Main content + sidebar ────────────────────────── */}
            <div style={{ display: 'flex', gap: 'var(--spacing-16)', alignItems: 'flex-start', padding: '0 var(--spacing-20)' }}>

              {/* Left: Activity Timeline + Charts row */}
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--spacing-16)' }}>

                {/* Charts row: Request Volume + Top Tools */}
                <div style={{ display: 'flex', gap: 'var(--spacing-16)' }}>

                  {/* Request Volume */}
                  <div
                    style={{
                      flex: 2,
                      background: 'var(--color-bg-panel)',
                      border: '1px solid var(--color-border-default)',
                      borderRadius: 'var(--radius-lg)',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        padding: '12px 16px',
                        borderBottom: '1px solid var(--color-border-default)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <p style={{ margin: 0, fontSize: 'var(--font-size-body-sm)', fontWeight: 600, color: 'var(--color-text-primary)' }}>
                        Request Volume Over Time
                      </p>
                      <button
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: 3,
                          padding: '3px 8px',
                          border: '1px solid var(--color-border-default)',
                          borderRadius: 'var(--radius-md)',
                          background: 'transparent',
                          color: 'var(--color-text-secondary)',
                          fontSize: 11,
                          cursor: 'pointer',
                        }}
                      >
                        Requests <RiArrowDownSLine size={11} />
                      </button>
                    </div>
                    <div style={{ padding: '8px 0 0' }}>
                      <AreaChart
                        xData={agent.requestVolume.map((_, i) => `${i}h`)}
                        series={[{
                          name: 'Requests',
                          data: agent.requestVolume,
                          color: 'var(--color-teal)',
                          areaColorTop: 'rgba(70,175,184,0.35)',
                          areaColorBottom: 'rgba(70,175,184,0.03)',
                        }]}
                        height={180}
                      />
                    </div>
                  </div>

                  {/* Top Tools Used */}
                  <div
                    style={{
                      flex: 1,
                      background: 'var(--color-bg-panel)',
                      border: '1px solid var(--color-border-default)',
                      borderRadius: 'var(--radius-lg)',
                      overflow: 'hidden',
                    }}
                  >
                    <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--color-border-default)' }}>
                      <p style={{ margin: 0, fontSize: 'var(--font-size-body-sm)', fontWeight: 600, color: 'var(--color-text-primary)' }}>
                        Top Tools Used
                      </p>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', padding: '8px 8px 0' }}>
                      <DonutChart
                        data={agent.toolUsage.map((t, i) => ({
                          name: t.tool,
                          value: t.count,
                          color: DONUT_COLORS[i % DONUT_COLORS.length],
                        }))}
                        height={140}
                        innerRadius="52%"
                        outerRadius="78%"
                        showLegend={false}
                      />
                    </div>
                    {/* Legend */}
                    <div style={{ padding: '4px 16px 12px', display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {agent.toolUsage.map((t, i) => (
                        <div key={t.tool} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ width: 8, height: 8, borderRadius: '50%', background: DONUT_COLORS[i % DONUT_COLORS.length], flexShrink: 0, display: 'inline-block' }} />
                            <span style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>{t.tool}</span>
                          </div>
                          <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-text-primary)' }}>{t.pct.toFixed(1)}%</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Activity Timeline */}
                <div
                  style={{
                    background: 'var(--color-bg-panel)',
                    border: '1px solid var(--color-border-default)',
                    borderRadius: 'var(--radius-lg)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      padding: '12px 16px',
                      borderBottom: '1px solid var(--color-border-default)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <p style={{ margin: 0, fontSize: 'var(--font-size-body-sm)', fontWeight: 600, color: 'var(--color-text-primary)' }}>
                      Activity Timeline
                    </p>
                    <RiInformationLine size={13} style={{ color: 'var(--color-text-muted)' }} />
                  </div>
                  <div>
                    {agent.activityTimeline.map((item, idx) => (
                      <div
                        key={idx}
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 10,
                          padding: '10px 16px',
                          borderBottom: idx < agent.activityTimeline.length - 1 ? '1px solid var(--color-border-muted)' : 'none',
                        }}
                      >
                        <span
                          style={{
                            width: 8, height: 8,
                            borderRadius: '50%',
                            background: ACTIVITY_DOT[item.status],
                            flexShrink: 0,
                            marginTop: 4,
                          }}
                        />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: 11, color: 'var(--color-text-muted)', flexShrink: 0 }}>{item.time}</span>
                            <span style={{ fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-primary)', fontWeight: 500 }}>{item.action}</span>
                            <span
                              style={{
                                fontSize: 10, fontWeight: 600,
                                color: ACTIVITY_DOT[item.status],
                                textTransform: 'capitalize',
                              }}
                            >
                              — {item.status.charAt(0).toUpperCase() + item.status.slice(1)}
                            </span>
                            <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>— {item.duration}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div style={{ padding: '10px 16px', borderTop: '1px solid var(--color-border-muted)' }}>
                    <button
                      style={{
                        border: 'none',
                        background: 'transparent',
                        color: 'var(--color-primary)',
                        fontSize: 'var(--font-size-body-sm)',
                        fontWeight: 500,
                        cursor: 'pointer',
                        padding: 0,
                      }}
                    >
                      View all activity →
                    </button>
                  </div>
                </div>
              </div>

              {/* Right sidebar ~280px */}
              <div style={{ width: 280, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 'var(--spacing-16)' }}>

                {/* Agent Details */}
                <div
                  style={{
                    background: 'var(--color-bg-panel)',
                    border: '1px solid var(--color-border-default)',
                    borderRadius: 'var(--radius-lg)',
                    overflow: 'hidden',
                  }}
                >
                  <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--color-border-default)' }}>
                    <p style={{ margin: 0, fontSize: 'var(--font-size-body-sm)', fontWeight: 600, color: 'var(--color-text-primary)' }}>
                      Agent Details
                    </p>
                  </div>
                  <div style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {[
                      { label: 'Agent ID',     value: agent.agentDetails.agentId },
                      { label: 'Type',         value: agent.agentDetails.type },
                      { label: 'Model',        value: agent.agentDetails.model },
                      { label: 'Created',      value: agent.agentDetails.created },
                      { label: 'Environment',  value: agent.agentDetails.environment },
                      { label: 'Owner',        value: agent.agentDetails.owner },
                      { label: 'Last Updated', value: agent.agentDetails.lastUpdated },
                    ].map(({ label, value }) => (
                      <div key={label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                        <span style={{ fontSize: 11, color: 'var(--color-text-muted)', flexShrink: 0 }}>{label}</span>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 500,
                            color: 'var(--color-text-primary)',
                            textAlign: 'right',
                            wordBreak: 'break-word',
                          }}
                        >
                          {value}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Recent Failures */}
                <div
                  style={{
                    background: 'var(--color-bg-panel)',
                    border: '1px solid var(--color-border-default)',
                    borderRadius: 'var(--radius-lg)',
                    overflow: 'hidden',
                  }}
                >
                  <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--color-border-default)' }}>
                    <p style={{ margin: 0, fontSize: 'var(--font-size-body-sm)', fontWeight: 600, color: 'var(--color-text-primary)' }}>
                      Recent Failures
                    </p>
                  </div>
                  <div>
                    {agent.recentFailures.length === 0 ? (
                      <div style={{ padding: '16px', textAlign: 'center' }}>
                        <p style={{ margin: 0, fontSize: 11, color: 'var(--color-success)' }}>No recent failures</p>
                      </div>
                    ) : (
                      agent.recentFailures.map((f, idx) => (
                        <div
                          key={idx}
                          style={{
                            display: 'flex',
                            gap: 10,
                            padding: '10px 16px',
                            borderBottom: idx < agent.recentFailures.length - 1 ? '1px solid var(--color-border-muted)' : 'none',
                          }}
                        >
                          <span
                            style={{
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              width: 28, height: 28,
                              borderRadius: 'var(--radius-md)',
                              background: SEVERITY_BG[f.severity],
                              color: SEVERITY_COLOR[f.severity],
                              flexShrink: 0,
                              marginTop: 1,
                            }}
                          >
                            <RiErrorWarningLine size={13} />
                          </span>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <p style={{ margin: 0, fontSize: 11, fontWeight: 600, color: 'var(--color-text-primary)', lineHeight: 1.3 }}>
                              {f.title}
                            </p>
                            <p style={{ margin: '2px 0 0', fontSize: 10, color: 'var(--color-text-muted)', lineHeight: 1.4 }}>
                              {f.description}
                            </p>
                            <p style={{ margin: '3px 0 0', fontSize: 10, color: 'var(--color-text-muted)' }}>
                              {f.time}
                            </p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
