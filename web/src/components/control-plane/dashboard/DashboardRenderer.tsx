import React from 'react';

import { selectAllDashboards, useControlPlaneStore } from '../../../stores/useControlPlaneStore';
import DashboardGrid from './DashboardGrid';
import DashboardHeader from './DashboardHeader';

interface DashboardRendererProps {
  onAddWidget?: () => void;
}

export default function DashboardRenderer({ onAddWidget }: DashboardRendererProps) {
  const {
    activeDashboardId,
    timeRange,
    dashboardWidgets,
    setTimeRange,
    removeWidget,
  } = useControlPlaneStore();
  const allDashboards = useControlPlaneStore(selectAllDashboards);

  const dashboard = allDashboards.find((d) => d.id === activeDashboardId);
  const widgets = dashboardWidgets[activeDashboardId] ?? dashboard?.widgets ?? [];

  if (!dashboard) {
    return (
      <div className="flex items-center justify-center flex-1 min-h-0">
        <p className="text-text-secondary text-body-md">Dashboard not found: {activeDashboardId}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
      <DashboardHeader
        dashboard={dashboard}
        timeRangePreset={timeRange.preset}
        onTimeRangeChange={setTimeRange}
        onAddWidget={onAddWidget}
      />
      <DashboardGrid
        widgets={widgets}
        dashboardId={activeDashboardId}
        onRemoveWidget={(id) => removeWidget(activeDashboardId, id)}
      />
    </div>
  );
}
