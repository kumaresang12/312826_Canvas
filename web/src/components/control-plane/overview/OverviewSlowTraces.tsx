import React from 'react';

import { MOCK_SLOW_TRACES } from '../../../mocks/controlPlane/mockOverview';
import OverviewMiniTable from './OverviewMiniTable';

const COLUMNS = [
  { label: 'Trace ID' },
  { label: 'Latency (p95)' },
  { label: 'Agent' },
];

const GRID = 'minmax(120px,1fr) 80px minmax(100px,1fr)';

function latencyColor(latency: string): string {
  const s = parseFloat(latency);
  if (s > 10) return 'var(--color-danger, #ef4444)';
  if (s > 7)  return 'var(--color-warning, #f59e0b)';
  return 'var(--color-text-primary)';
}

export default function OverviewSlowTraces() {
  const rows = MOCK_SLOW_TRACES.map((trace) => (
    <>
      <span style={{ fontSize: 12, fontFamily: 'monospace', color: 'var(--color-text-secondary)' }}>
        {trace.traceId}
      </span>
      <span style={{ fontSize: 13, fontWeight: 700, color: latencyColor(trace.latency) }}>
        {trace.latency}
      </span>
      <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
        {trace.agent}
      </span>
    </>
  ));

  return (
    <OverviewMiniTable
      columns={COLUMNS}
      gridTemplateColumns={GRID}
      rows={rows}
      viewAllLabel="View all traces"
      viewAllSection="obs-traces"
    />
  );
}
