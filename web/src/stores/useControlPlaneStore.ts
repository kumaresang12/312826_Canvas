import { create } from 'zustand';

import { MOCK_DASHBOARDS } from '../mocks/controlPlane/mockDashboards';
import type { TimeRange, TimeRangePreset, Widget, WidgetLayout } from '../types/controlPlane';

function makeTimeRange(preset: TimeRangePreset): TimeRange {
  const now = new Date();
  const map: Record<TimeRangePreset, number> = {
    '1h': 3600000,
    '6h': 21600000,
    '24h': 86400000,
    '7d': 604800000,
    '30d': 2592000000,
  };
  return {
    preset,
    from: new Date(now.getTime() - map[preset]),
    to: now,
  };
}

/** Build initial widget map from mock dashboards */
function buildInitialWidgets(): Record<string, Widget[]> {
  const map: Record<string, Widget[]> = {};
  for (const d of MOCK_DASHBOARDS) {
    map[d.id] = [...d.widgets];
  }
  return map;
}

export interface ControlPlaneStore {
  activeDashboardId: string;
  timeRange: TimeRange;
  variables: Record<string, string>;

  /** Mutable widgets per dashboard — source of truth for the grid */
  dashboardWidgets: Record<string, Widget[]>;

  setActiveDashboard: (id: string) => void;
  setTimeRange: (preset: TimeRangePreset) => void;
  setVariable: (name: string, value: string) => void;

  /** Dashboard builder actions */
  addWidget: (dashboardId: string, widget: Widget) => void;
  removeWidget: (dashboardId: string, widgetId: string) => void;
  updateWidget: (dashboardId: string, widgetId: string, patch: Partial<Pick<Widget, 'title' | 'queryConfig' | 'displayConfig'>>) => void;
  updateWidgetLayouts: (dashboardId: string, layouts: { id: string; layout: WidgetLayout }[]) => void;
}

export const useControlPlaneStore = create<ControlPlaneStore>((set) => ({
  activeDashboardId: 'ai-ops-overview',
  timeRange: makeTimeRange('24h'),
  variables: {},
  dashboardWidgets: buildInitialWidgets(),

  setActiveDashboard: (id) => set({ activeDashboardId: id }),
  setTimeRange: (preset) => set({ timeRange: makeTimeRange(preset) }),
  setVariable: (name, value) =>
    set((s) => ({ variables: { ...s.variables, [name]: value } })),

  addWidget: (dashboardId, widget) =>
    set((s) => {
      const existing = s.dashboardWidgets[dashboardId] ?? [];
      return {
        dashboardWidgets: {
          ...s.dashboardWidgets,
          [dashboardId]: [...existing, widget],
        },
      };
    }),

  removeWidget: (dashboardId, widgetId) =>
    set((s) => {
      const existing = s.dashboardWidgets[dashboardId] ?? [];
      return {
        dashboardWidgets: {
          ...s.dashboardWidgets,
          [dashboardId]: existing.filter((w) => w.id !== widgetId),
        },
      };
    }),

  updateWidget: (dashboardId, widgetId, patch) =>
    set((s) => {
      const existing = s.dashboardWidgets[dashboardId] ?? [];
      return {
        dashboardWidgets: {
          ...s.dashboardWidgets,
          [dashboardId]: existing.map((w) =>
            w.id === widgetId ? { ...w, ...patch } : w
          ),
        },
      };
    }),

  updateWidgetLayouts: (dashboardId, layouts) =>
    set((s) => {
      const existing = s.dashboardWidgets[dashboardId] ?? [];
      const layoutMap = new Map(layouts.map((l) => [l.id, l.layout]));
      return {
        dashboardWidgets: {
          ...s.dashboardWidgets,
          [dashboardId]: existing.map((w) =>
            layoutMap.has(w.id) ? { ...w, layout: layoutMap.get(w.id)! } : w
          ),
        },
      };
    }),
}));
