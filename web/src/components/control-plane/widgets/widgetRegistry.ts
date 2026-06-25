import { lazy } from 'react';

import type { WidgetType } from '../../../types/controlPlane';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type LazyComponent = React.LazyExoticComponent<React.ComponentType<any>>;

export const WIDGET_REGISTRY: Partial<Record<WidgetType, LazyComponent>> = {
  'metric-card':    lazy(() => import('./MetricCard')),
  'line-chart':     lazy(() => import('./LineChartWidget')),
  'bar-chart':      lazy(() => import('./BarChartWidget')),
  'area-chart':     lazy(() => import('./AreaChartWidget')),
  gauge:            lazy(() => import('./GaugeWidget')),
  heatmap:          lazy(() => import('./HeatmapWidget')),
  'data-table':     lazy(() => import('./DataTableWidget')),
  'alert-list':     lazy(() => import('./AlertListWidget')),
  'slo-tracker':    lazy(() => import('./SloTrackerWidget')),
  // Phase 1 additions
  'donut-chart':    lazy(() => import('./DonutChartWidget')),
  'stat-list':      lazy(() => import('./StatListWidget')),
  'progress-bar':   lazy(() => import('./ProgressBarWidget')),
  'event-feed':     lazy(() => import('./EventFeedWidget')),
  'comparison-bar': lazy(() => import('./ComparisonBarWidget')),
};
