import React, { useState } from 'react';
import { RiArrowDownSLine, RiArrowUpSLine } from 'react-icons/ri';

import type { WidgetComponentProps } from './WidgetWrapper';

type SortDir = 'asc' | 'desc' | null;

export default function DataTableWidget({ tableData }: WidgetComponentProps) {
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>(null);

  if (!tableData || tableData.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-text-secondary text-body-sm">No data available</p>
      </div>
    );
  }

  const columns = Object.keys(tableData[0]);

  const sorted = [...tableData].sort((a, b) => {
    if (!sortKey || !sortDir) return 0;
    const av = a[sortKey];
    const bv = b[sortKey];
    const cmp = String(av).localeCompare(String(bv), undefined, { numeric: true });
    return sortDir === 'asc' ? cmp : -cmp;
  });

  function handleSort(key: string) {
    if (sortKey !== key) {
      setSortKey(key);
      setSortDir('asc');
    } else if (sortDir === 'asc') {
      setSortDir('desc');
    } else {
      setSortKey(null);
      setSortDir(null);
    }
  }

  return (
    <div style={{ height: '100%', overflowY: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
        <thead>
          <tr
            style={{
              background: 'var(--color-bg-canvas, #f8fafc)',
              position: 'sticky',
              top: 0,
              zIndex: 1,
            }}
          >
            {columns.map((col) => (
              <th
                key={col}
                onClick={() => handleSort(col)}
                style={{
                  padding: '8px 12px',
                  textAlign: 'left',
                  fontWeight: 600,
                  color: 'var(--color-text-secondary, #64748b)',
                  cursor: 'pointer',
                  userSelect: 'none',
                  borderBottom: '1px solid var(--color-border-light, #f1f5f9)',
                  whiteSpace: 'nowrap',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  {col.replace(/_/g, ' ')}
                  {sortKey === col ? (
                    sortDir === 'asc' ? (
                      <RiArrowUpSLine size={14} />
                    ) : (
                      <RiArrowDownSLine size={14} />
                    )
                  ) : null}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row, i) => (
            <tr
              key={i}
              style={{
                borderBottom: '1px solid var(--color-border-light, #f1f5f9)',
                background: i % 2 === 0 ? 'transparent' : 'var(--color-bg-canvas, #f8fafc)',
              }}
            >
              {columns.map((col) => (
                <td
                  key={col}
                  style={{
                    padding: '7px 12px',
                    color: 'var(--color-text-primary, #1e293b)',
                  }}
                >
                  {String(row[col] ?? '')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
