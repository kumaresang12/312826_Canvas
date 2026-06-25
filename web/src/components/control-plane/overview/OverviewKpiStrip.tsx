import React from 'react';

import { MOCK_OVERVIEW_KPIS } from '../../../mocks/controlPlane/mockOverview';
import type { KpiId } from '../../../stores/useOverviewStore';
import OverviewKpiCard from './OverviewKpiCard';

interface OverviewKpiStripProps {
  visibleKpis: KpiId[];
}

export default function OverviewKpiStrip({ visibleKpis }: OverviewKpiStripProps) {
  const kpis = MOCK_OVERVIEW_KPIS.filter((k) => visibleKpis.includes(k.id as KpiId));

  return (
    <div
      style={{
        display: 'flex',
        gap: 12,
        flexWrap: 'wrap',
      }}
    >
      {kpis.map((kpi) => (
        <OverviewKpiCard key={kpi.id} kpi={kpi} />
      ))}
    </div>
  );
}
