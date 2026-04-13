/**
 * Type definitions for the MCP Dashboard UI component.
 * These match the API response shape for uiKind === "dashboard".
 */

export interface DashboardMetricsDriver {
  current: number | string;
  target: number | string;
  unit?: string;
}

export interface DashboardMetricsLever {
  current: number | string;
  change?: string;
  target: number | string;
}

export interface DashboardValueDriver {
  title: string;
  description: string;
  metrics: DashboardMetricsDriver;
}

export interface DashboardValueLever {
  title: string;
  description: string;
  metrics: DashboardMetricsLever;
}

export interface DashboardAction {
  label: string;
  action: string;
}

export interface DashboardFilters {
  performanceAgainst: string[];
  default: string;
}

export interface DashboardData {
  ambition: {
    description: string;
  };
  valueDrivers: DashboardValueDriver[];
  valueLevers: DashboardValueLever[];
  summary: {
    message: string;
  };
  actions?: DashboardAction[];
  filters?: DashboardFilters;
}

export interface DashboardPayload {
  responseType: 'ui';
  uiKind: 'dashboard';
  title?: string;
  data: DashboardData;
}
