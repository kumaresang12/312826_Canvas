import React from 'react';

import type { WidgetComponentProps } from './WidgetWrapper';

export default function StatListWidget({ tableData }: WidgetComponentProps) {
  if (!tableData.length) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-text-secondary text-body-sm">No data available</p>
      </div>
    );
  }

  return (
    <div style={{ padding: '4px 0', overflowY: 'auto', height: '100%' }}>
      {tableData.map((row, i) => {
        const label = String(row.label ?? '');
        const value = String(row.value ?? '');
        const badge = row.badge ? String(row.badge) : undefined;
        const badgeColor = row.badgeColor ? String(row.badgeColor) : 'var(--color-text-muted)';
        const badgeBg = row.badgeBg ? String(row.badgeBg) : 'var(--color-bg-muted)';
        const isLast = i === tableData.length - 1;

        return (
          <div
            key={i}
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '8px 16px',
              borderBottom: isLast ? 'none' : '1px solid var(--color-border-muted)',
              gap: 8,
            }}
          >
            <span style={{ flex: 1, fontSize: 12, color: 'var(--color-text-secondary)' }}>
              {label}
            </span>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text-primary)', flexShrink: 0 }}>
              {value}
            </span>
            {badge && (
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 500,
                  padding: '1px 6px',
                  borderRadius: 'var(--radius-full)',
                  background: badgeBg,
                  color: badgeColor,
                  flexShrink: 0,
                }}
              >
                {badge}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
