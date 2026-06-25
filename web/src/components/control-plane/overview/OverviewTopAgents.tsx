import React from 'react';

import { MOCK_TOP_AGENTS } from '../../../mocks/controlPlane/mockOverview';
import { formatCompact } from '../utils/formatNumber';
import { navigateCPSection } from '../utils/navigateSection';

const MAX = Math.max(...MOCK_TOP_AGENTS.map((a) => a.requests));

export default function OverviewTopAgents() {
  return (
    <div style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto', height: '100%', boxSizing: 'border-box' }}>
      {MOCK_TOP_AGENTS.map((agent) => {
        const pct = (agent.requests / MAX) * 100;
        return (
          <div key={agent.name} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{
                  width: 24, height: 24, borderRadius: '50%',
                  background: agent.color + '22',
                  border: `1px solid ${agent.color}44`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  flexShrink: 0,
                  fontSize: 10, fontWeight: 700, color: agent.color,
                }}>
                  {agent.name[0]}
                </span>
                <span style={{ fontSize: 13, color: 'var(--color-text-primary)', fontWeight: 500 }}>
                  {agent.name}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-text-primary)' }}>
                  {formatCompact(agent.requests, 0)}
                </span>
                <span style={{
                  fontSize: 11, fontWeight: 600,
                  color: agent.deltaPositive ? 'var(--color-success, #22c55e)' : 'var(--color-danger, #ef4444)',
                }}>
                  {agent.delta}
                </span>
              </div>
            </div>
            <div style={{ height: 6, background: 'var(--color-bg-muted)', borderRadius: 4, overflow: 'hidden' }}>
              <div style={{
                height: '100%',
                width: `${pct}%`,
                background: agent.color,
                borderRadius: 4,
                transition: 'width 600ms ease',
              }} />
            </div>
          </div>
        );
      })}

      <button
        style={{
          marginTop: 4, padding: '6px 0',
          border: 'none', background: 'transparent',
          color: 'var(--color-primary)', fontSize: 13, cursor: 'pointer',
          textAlign: 'left', fontWeight: 500,
        }}
        onClick={() => navigateCPSection('agents-list')}
      >
        View all agents →
      </button>
    </div>
  );
}
