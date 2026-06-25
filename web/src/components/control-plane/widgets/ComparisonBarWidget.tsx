import React from 'react';

import type { WidgetComponentProps } from './WidgetWrapper';

export default function ComparisonBarWidget({ tableData }: WidgetComponentProps) {
  if (!tableData.length) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-text-secondary text-body-sm">No data available</p>
      </div>
    );
  }

  // Compute max across all "before" values for proportional bar widths
  const maxBefore = Math.max(...tableData.map((r) => Number(r.before ?? 0)), 1);

  return (
    <div style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 14, height: '100%', overflowY: 'auto' }}>
      {/* Legend */}
      <div style={{ display: 'flex', gap: 14, fontSize: 11, color: 'var(--color-text-muted)', flexShrink: 0 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 10, height: 4, borderRadius: 2, background: 'var(--color-border-default)', display: 'inline-block' }} />
          Before
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 10, height: 4, borderRadius: 2, background: 'var(--color-primary)', display: 'inline-block' }} />
          After
        </span>
      </div>

      {tableData.map((row, i) => {
        const label = String(row.label ?? '');
        const before = Number(row.before ?? 0);
        const after = Number(row.after ?? 0);
        const unit = row.unit ? String(row.unit) : '';
        const improvement = row.improvement ? String(row.improvement) : null;
        const beforePct = (before / maxBefore) * 100;
        const afterPct = (after / maxBefore) * 100;
        const improved = after < before;

        return (
          <div key={i}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--color-text-secondary)' }}>{label}</span>
              {improvement && (
                <span style={{ fontSize: 11, fontWeight: 600, color: improved ? 'var(--color-success)' : 'var(--color-danger)' }}>
                  {improvement}
                </span>
              )}
            </div>

            {/* Before bar */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <span style={{ fontSize: 10, color: 'var(--color-text-muted)', width: 32, textAlign: 'right', flexShrink: 0 }}>was</span>
              <div style={{ flex: 1, height: 8, background: 'var(--color-bg-muted)', borderRadius: 'var(--radius-full)', overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${beforePct}%`, background: 'var(--color-border-default)', borderRadius: 'var(--radius-full)' }} />
              </div>
              <span style={{ fontSize: 11, color: 'var(--color-text-muted)', width: 48, flexShrink: 0, textAlign: 'right' }}>
                {before}{unit}
              </span>
            </div>

            {/* After bar */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 10, color: 'var(--color-text-muted)', width: 32, textAlign: 'right', flexShrink: 0 }}>now</span>
              <div style={{ flex: 1, height: 8, background: 'var(--color-bg-muted)', borderRadius: 'var(--radius-full)', overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${afterPct}%`, background: 'var(--color-primary)', borderRadius: 'var(--radius-full)' }} />
              </div>
              <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-text-primary)', width: 48, flexShrink: 0, textAlign: 'right' }}>
                {after}{unit}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
