import React from 'react';

import type { Slo } from '../../../types/controlPlane';
import type { WidgetComponentProps } from './WidgetWrapper';

function SloRow({ slo }: { slo: Slo }) {
  const isHealthy = slo.status === 'healthy';
  const isBreached = slo.status === 'breached';

  const barColor = isBreached ? '#ef4444' : isHealthy ? '#22c55e' : '#f59e0b';
  const statusColor = isBreached ? '#dc2626' : isHealthy ? '#16a34a' : '#d97706';
  const statusLabel = isBreached ? 'Breached' : isHealthy ? 'Healthy' : 'At Risk';

  return (
    <div style={{ padding: '10px 12px', borderBottom: '1px solid var(--color-border-light, #f1f5f9)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
        <div style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
          <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-text-primary, #1e293b)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {slo.name}
          </p>
          <p style={{ fontSize: 10, color: 'var(--color-text-secondary, #64748b)', margin: 0 }}>
            {slo.window} window
          </p>
        </div>
        <span style={{ fontSize: 10, fontWeight: 700, color: statusColor, flexShrink: 0 }}>
          {statusLabel}
        </span>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 4 }}>
        <span style={{ color: '#94a3b8' }}>Target: {slo.targetPercentage}%</span>
        <span style={{ color: 'var(--color-text-primary, #1e293b)', fontWeight: 600 }}>
          Actual: {slo.actualPercentage}%
        </span>
      </div>

      {/* Error budget bar */}
      <div style={{ height: 6, background: '#e2e8f0', borderRadius: 3, overflow: 'hidden' }}>
        <div
          style={{
            height: '100%',
            width: `${slo.errorBudgetRemaining}%`,
            background: barColor,
            borderRadius: 3,
            transition: 'width 0.4s ease',
          }}
        />
      </div>
      <p style={{ fontSize: 10, color: '#94a3b8', marginTop: 3, margin: '3px 0 0' }}>
        Error budget remaining: {slo.errorBudgetRemaining}%
      </p>
    </div>
  );
}

export default function SloTrackerWidget({ slos }: WidgetComponentProps) {
  if (!slos || slos.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-text-secondary text-body-sm">No SLOs configured</p>
      </div>
    );
  }

  return (
    <div style={{ height: '100%', overflowY: 'auto' }}>
      {slos.map((slo) => (
        <SloRow key={slo.id} slo={slo} />
      ))}
    </div>
  );
}
