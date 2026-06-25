import React from 'react';

import { navigateCPSection } from '../utils/navigateSection';

export interface MiniTableColumn {
  label: string;
  width?: string;
}

interface OverviewMiniTableProps {
  columns: MiniTableColumn[];
  gridTemplateColumns: string;
  rows: React.ReactNode[];
  viewAllLabel: string;
  viewAllSection: string;
}

export default function OverviewMiniTable({
  columns,
  gridTemplateColumns,
  rows,
  viewAllLabel,
  viewAllSection,
}: OverviewMiniTableProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Header */}
      <div style={{
        display: 'grid',
        gridTemplateColumns,
        padding: '8px 16px',
        borderBottom: '1px solid var(--color-border-default)',
        background: 'var(--color-bg-canvas)',
        flexShrink: 0,
      }}>
        {columns.map((col) => (
          <span
            key={col.label}
            style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}
          >
            {col.label}
          </span>
        ))}
      </div>

      {/* Rows */}
      <div style={{ flex: 1, overflowY: 'auto' }}>
        {rows.map((row, i) => (
          <div
            key={i}
            style={{
              display: 'grid',
              gridTemplateColumns,
              padding: '10px 16px',
              borderBottom: i < rows.length - 1 ? '1px solid var(--color-border-default)' : 'none',
              alignItems: 'center',
            }}
          >
            {row}
          </div>
        ))}
      </div>

      {/* Footer */}
      <div style={{ padding: '10px 16px', borderTop: '1px solid var(--color-border-default)', flexShrink: 0 }}>
        <button
          style={{ border: 'none', background: 'transparent', color: 'var(--color-primary)', fontSize: 13, cursor: 'pointer', padding: 0, fontWeight: 500 }}
          onClick={() => navigateCPSection(viewAllSection)}
        >
          {viewAllLabel} →
        </button>
      </div>
    </div>
  );
}
