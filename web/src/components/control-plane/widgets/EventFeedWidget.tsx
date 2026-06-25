import React from 'react';

import type { WidgetComponentProps } from './WidgetWrapper';

const SEVERITY_COLOR: Record<string, string> = {
  critical: 'var(--color-danger)',
  high:     'var(--color-danger)',
  warning:  'var(--color-warning)',
  medium:   'var(--color-warning)',
  info:     'var(--color-info, #6366f1)',
  low:      'var(--color-text-muted)',
  positive: 'var(--color-success)',
};

export default function EventFeedWidget({ tableData }: WidgetComponentProps) {
  if (!tableData.length) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-text-secondary text-body-sm">No events</p>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflowY: 'auto' }}>
      {tableData.map((row, i) => {
        const severity = String(row.severity ?? 'info').toLowerCase();
        const title = String(row.title ?? '');
        const message = String(row.message ?? '');
        const time = String(row.time ?? '');
        const color = SEVERITY_COLOR[severity] ?? 'var(--color-text-muted)';
        const isLast = i === tableData.length - 1;

        return (
          <div
            key={i}
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 10,
              padding: '9px 16px',
              borderBottom: isLast ? 'none' : '1px solid var(--color-border-muted)',
            }}
          >
            {/* Severity dot */}
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: '50%',
                background: color,
                flexShrink: 0,
                marginTop: 4,
              }}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              {title && (
                <p style={{ margin: '0 0 2px', fontSize: 12, fontWeight: 600, color: 'var(--color-text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {title}
                </p>
              )}
              {message && (
                <p style={{ margin: 0, fontSize: 11, color: 'var(--color-text-secondary)', lineHeight: 1.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {message}
                </p>
              )}
            </div>
            {time && (
              <span style={{ fontSize: 10, color: 'var(--color-text-muted)', flexShrink: 0, marginTop: 2 }}>
                {time}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
