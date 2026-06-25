import React from 'react';

import type { WidgetComponentProps } from './WidgetWrapper';

export default function ProgressBarWidget({ widget, scalarData, tableData }: WidgetComponentProps) {
  // Supports two modes:
  // 1. scalarData: current value; displayConfig.thresholds[0].value = total
  // 2. tableData rows: [{label, value, total, unit, color?}] for multi-bar variant

  if (tableData.length) {
    return (
      <div style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 10, height: '100%', overflowY: 'auto' }}>
        {tableData.map((row, i) => {
          const label = String(row.label ?? '');
          const current = Number(row.value ?? 0);
          const total = Number(row.total ?? 100);
          const unit = row.unit ? String(row.unit) : '';
          const color = row.color ? String(row.color) : 'var(--color-primary)';
          const pct = total > 0 ? Math.min(100, (current / total) * 100) : 0;

          return (
            <div key={i}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
                <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>{label}</span>
                <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-text-primary)' }}>
                  {current}{unit} / {total}{unit} · {pct.toFixed(0)}%
                </span>
              </div>
              <div style={{ height: 8, background: 'var(--color-border-default)', borderRadius: 'var(--radius-full)', overflow: 'hidden' }}>
                <div
                  style={{
                    height: '100%',
                    width: `${pct}%`,
                    background: color,
                    borderRadius: 'var(--radius-full)',
                    transition: 'width 0.4s ease',
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  // Single-value mode from scalarData
  if (!scalarData) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-text-secondary text-body-sm">No data available</p>
      </div>
    );
  }

  const total = widget.displayConfig?.thresholds?.[0]?.value ?? 100;
  const current = scalarData.value;
  const unit = scalarData.unit ?? '';
  const pct = total > 0 ? Math.min(100, (current / total) * 100) : 0;

  const barColor = pct >= 90
    ? 'var(--color-danger)'
    : pct >= 70
      ? 'var(--color-warning)'
      : 'var(--color-success)';

  return (
    <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: 12, height: '100%', justifyContent: 'center' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <span style={{ fontSize: 28, fontWeight: 700, color: 'var(--color-text-primary)', letterSpacing: '-0.02em' }}>
          {scalarData.formatted ?? `${current}${unit}`}
        </span>
        <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
          of {total}{unit}
        </span>
      </div>
      <div style={{ height: 10, background: 'var(--color-border-default)', borderRadius: 'var(--radius-full)', overflow: 'hidden' }}>
        <div
          style={{
            height: '100%',
            width: `${pct}%`,
            background: barColor,
            borderRadius: 'var(--radius-full)',
            transition: 'width 0.4s ease',
          }}
        />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: barColor }}>{pct.toFixed(0)}% used</span>
        {widget.description && (
          <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>{widget.description}</span>
        )}
      </div>
    </div>
  );
}
