import React from 'react';

import type { OverviewKpi } from '../../../mocks/controlPlane/mockOverview';
import Sparkline from '../shared/Sparkline';

interface OverviewKpiCardProps {
  kpi: OverviewKpi;
}

export default function OverviewKpiCard({ kpi }: OverviewKpiCardProps) {
  const isPositive = kpi.deltaPositive;
  const isUp = kpi.deltaDirection === 'up';
  // Good = positive metric going up, or negative metric going down
  const isGood = (isPositive && isUp) || (!isPositive && !isUp);
  const deltaColor = isGood ? 'var(--color-success, #22c55e)' : 'var(--color-danger, #ef4444)';
  const arrow = isUp ? '↑' : '↓';

  // Sparkline color matches delta sentiment
  const sparkColor = isGood ? '#22c55e' : '#ef4444';

  return (
    <div
      style={{
        flex: '1 1 160px',
        minWidth: 160,
        padding: '14px 16px',
        background: 'var(--color-bg-panel)',
        border: '1px solid var(--color-border-default)',
        borderRadius: 'var(--radius-lg, 12px)',
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        overflow: 'hidden',
      }}
    >
      {/* Label */}
      <p style={{
        margin: 0,
        fontSize: 'var(--font-size-helper, 0.75rem)',
        color: 'var(--color-text-secondary)',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      }}>
        {kpi.label}
      </p>

      {/* Value + Sparkline row */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 }}>
        <p style={{
          margin: 0,
          fontSize: 'clamp(1.25rem, 2vw, 1.6rem)',
          fontWeight: 700,
          color: 'var(--color-text-primary)',
          lineHeight: 1,
          whiteSpace: 'nowrap',
        }}>
          {kpi.value}
        </p>
        <Sparkline
          data={kpi.sparkline}
          color={sparkColor}
          width={72}
          height={28}
          strokeWidth={1.5}
        />
      </div>

      {/* Delta */}
      <p style={{
        margin: 0,
        fontSize: 'var(--font-size-helper, 0.75rem)',
        color: deltaColor,
        fontWeight: 500,
      }}>
        {arrow} {kpi.delta} vs yesterday
      </p>
    </div>
  );
}
