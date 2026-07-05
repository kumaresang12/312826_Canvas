// ─── Widget Types ───────────────────────────────────────────────────────────

export type WidgetType =
  | 'metric-card'
  | 'line-chart'
  | 'bar-chart'
  | 'area-chart'
  | 'gauge'
  | 'heatmap'
  | 'data-table'
  | 'alert-list'
  | 'slo-tracker'
  // Phase 1 additions
  | 'donut-chart'
  | 'stat-list'
  | 'progress-bar'
  | 'event-feed'
  | 'comparison-bar';

export interface WidgetLayout {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface WidgetQueryConfig {
  metricName: string;
  aggregation?: 'avg' | 'sum' | 'max' | 'min' | 'count';
  filters?: Record<string, string>;
  groupBy?: string[];
}

export interface ThresholdLine {
  value: number;
  label?: string;
  color?: string;
}

export interface WidgetDisplayConfig {
  unit?: string;
  decimals?: number;
  /** Reference lines rendered as horizontal overlays on chart widgets */
  thresholds?: ThresholdLine[];
  colorScheme?: string;
}

export type DataSourceType = 'servicenow' | 'splunk' | 'prometheus' | 'datadog' | 'custom' | 'rai';

export interface WidgetDataSource {
  name: string;
  type: DataSourceType;
}

export interface Widget {
  id: string;
  title: string;
  type: WidgetType;
  queryConfig: WidgetQueryConfig;
  displayConfig?: WidgetDisplayConfig;
  layout: WidgetLayout;
  description?: string;
  dataSource?: WidgetDataSource;
}

// ─── Dashboard ────────────────────────────────────────────────────────────────

export interface DashboardVariable {
  name: string;
  label: string;
  options: VariableOption[];
  defaultValue: string;
}

export interface VariableOption {
  label: string;
  value: string;
}

export interface Dashboard {
  id: string;
  title: string;
  description: string;
  widgets: Widget[];
  variables?: DashboardVariable[];
  tags?: string[];
  /** True for user-created monitors (persisted in localStorage, later BFF) */
  isCustom?: boolean;
}

// ─── Metrics ─────────────────────────────────────────────────────────────────

export interface DataPoint {
  timestamp: number;
  value: number;
}

export interface Series {
  name: string;
  data: DataPoint[];
  color?: string;
}

export interface MetricQueryResponse {
  metricName: string;
  series: Series[];
  unit?: string;
  resolution?: string;
}

export interface ScalarValue {
  value: number;
  unit?: string;
  trend?: number; // percentage change
  trendDirection?: 'up' | 'down' | 'flat';
  formatted?: string;
}

// ─── Alerts ───────────────────────────────────────────────────────────────────

export type AlertSeverity = 'critical' | 'high' | 'medium' | 'low' | 'info';
export type AlertStatus = 'firing' | 'resolved' | 'acknowledged' | 'silenced';

export interface Alert {
  id: string;
  name: string;
  severity: AlertSeverity;
  status: AlertStatus;
  message: string;
  source: string;
  firedAt: string;
  resolvedAt?: string;
  labels?: Record<string, string>;
}

// ─── SLOs ─────────────────────────────────────────────────────────────────────

export interface Slo {
  id: string;
  name: string;
  description: string;
  targetPercentage: number;
  actualPercentage: number;
  errorBudgetRemaining: number; // 0–100
  window: string;
  status: 'healthy' | 'at-risk' | 'breached';
}

// ─── Time Range ───────────────────────────────────────────────────────────────

export type TimeRangePreset = '1h' | '6h' | '24h' | '7d' | '30d';

export interface TimeRange {
  preset: TimeRangePreset;
  from: Date;
  to: Date;
}

// ─── Data Table ───────────────────────────────────────────────────────────────

export interface DataTableColumn {
  key: string;
  label: string;
  sortable?: boolean;
  align?: 'left' | 'center' | 'right';
  formatter?: (value: unknown) => string;
}
