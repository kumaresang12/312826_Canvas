import React from 'react';

import { MOCK_RECENT_ERRORS } from '../../../mocks/controlPlane/mockOverview';
import OverviewMiniTable from './OverviewMiniTable';

const COLUMNS = [
  { label: 'Error Message' },
  { label: 'Occurrences' },
  { label: 'First Seen' },
  { label: 'Affected Agent' },
];

const GRID = 'minmax(140px,2fr) 80px 80px minmax(100px,1fr)';

export default function OverviewRecentErrors() {
  const rows = MOCK_RECENT_ERRORS.map((err) => (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden' }}>
        <span style={{
          width: 7, height: 7, borderRadius: '50%', flexShrink: 0,
          background: err.severity === 'critical' ? 'var(--color-danger, #ef4444)' : 'var(--color-warning, #f59e0b)',
        }} />
        <span style={{ fontSize: 13, color: 'var(--color-text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {err.message}
        </span>
      </div>
      <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text-primary)' }}>
        {err.occurrences.toLocaleString()}
      </span>
      <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>{err.firstSeen}</span>
      <span style={{ fontSize: 12, color: 'var(--color-text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {err.affectedAgent}
      </span>
    </>
  ));

  return (
    <OverviewMiniTable
      columns={COLUMNS}
      gridTemplateColumns={GRID}
      rows={rows}
      viewAllLabel="View all errors"
      viewAllSection="obs-errors"
    />
  );
}
