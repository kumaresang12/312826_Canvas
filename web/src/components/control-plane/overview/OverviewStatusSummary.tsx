import React from 'react';

import { MOCK_STATUS_SUMMARY } from '../../../mocks/controlPlane/mockOverview';
import { navigateCPSection } from '../utils/navigateSection';
import DonutChart from '../shared/charts/DonutChart';

export default function OverviewStatusSummary() {
  const { healthy, warning, error } = MOCK_STATUS_SUMMARY;
  const total = healthy + warning + error;

  const data = [
    { name: 'Healthy', value: healthy, color: '#22c55e' },
    { name: 'Warning', value: warning, color: '#f59e0b' },
    { name: 'Error',   value: error,   color: '#ef4444' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflowY: 'auto' }}>
      {/* Donut */}
      <div style={{ position: 'relative', flex: 1, minHeight: 180 }}>
        <DonutChart
          data={data}
          height={180}
          innerRadius="55%"
          outerRadius="78%"
          showLegend={false}
        />
        {/* Center label */}
        <div style={{
          position: 'absolute', top: '50%', left: '50%',
          transform: 'translate(-50%, -50%)',
          textAlign: 'center', pointerEvents: 'none',
        }}>
          <p style={{ margin: 0, fontSize: 22, fontWeight: 700, color: 'var(--color-text-primary)', lineHeight: 1 }}>
            {total}
          </p>
          <p style={{ margin: '2px 0 0', fontSize: 11, color: 'var(--color-text-muted)' }}>Total</p>
        </div>
      </div>

      {/* Legend */}
      <div style={{ padding: '0 16px 14px', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {data.map((d) => (
          <div key={d.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: d.color, flexShrink: 0 }} />
              <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>{d.name}</span>
            </div>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-text-primary)' }}>
              {d.value} <span style={{ fontWeight: 400, color: 'var(--color-text-muted)' }}>({Math.round(d.value / total * 100)}%)</span>
            </span>
          </div>
        ))}
      </div>

      <div style={{ padding: '0 16px 12px' }}>
        <button
          style={{
            border: 'none', background: 'transparent',
            color: 'var(--color-primary)', fontSize: 13, cursor: 'pointer', padding: 0, fontWeight: 500,
          }}
          onClick={() => navigateCPSection('agents-list')}
        >
          View all agents →
        </button>
      </div>
    </div>
  );
}
