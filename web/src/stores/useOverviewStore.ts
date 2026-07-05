import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { getTenantScope } from './tenantScope';

// ─── Available KPI IDs (in display order) ─────────────────────────────────────

export const ALL_KPI_IDS = [
  'total_requests',
  'success_rate',
  'avg_latency',
  'error_rate',
  'total_cost',
  'total_tokens',
] as const;

// ─── Available widget IDs (in default display order) ─────────────────────────

export const ALL_WIDGET_IDS = [
  'requests_over_time',
  'top_agents',
  'status_summary',
  'key_insights',
  'recent_errors',
  'latency_distribution',
  'slow_traces',
] as const;

export type KpiId = typeof ALL_KPI_IDS[number];
export type WidgetId = typeof ALL_WIDGET_IDS[number];

const DEFAULT_LAYOUT = {
  visibleKpis: [...ALL_KPI_IDS] as KpiId[],
  visibleWidgets: [...ALL_WIDGET_IDS] as WidgetId[],
};

export interface OverviewLayout {
  visibleKpis: KpiId[];
  visibleWidgets: WidgetId[];
}

export interface OverviewStore {
  layout: OverviewLayout;
  /** Draft layout while in edit mode — only committed on Save */
  draftLayout: OverviewLayout | null;
  isEditMode: boolean;

  enterEditMode: () => void;
  cancelEditMode: () => void;
  saveLayout: () => void;
  resetLayout: () => void;

  /** Draft mutations (only apply while in edit mode) */
  draftToggleWidget: (id: WidgetId) => void;
  draftMoveWidget: (id: WidgetId, dir: 'up' | 'down') => void;
  draftToggleKpi: (id: KpiId) => void;
}

export const useOverviewStore = create<OverviewStore>()(
  persist(
    (set) => ({
      layout: DEFAULT_LAYOUT,
      draftLayout: null,
      isEditMode: false,

      enterEditMode: () =>
        set((s) => ({ isEditMode: true, draftLayout: { ...s.layout, visibleKpis: [...s.layout.visibleKpis], visibleWidgets: [...s.layout.visibleWidgets] } })),

      cancelEditMode: () =>
        set({ isEditMode: false, draftLayout: null }),

      saveLayout: () =>
        set((s) => ({
          layout: s.draftLayout ?? s.layout,
          isEditMode: false,
          draftLayout: null,
        })),

      // Precondition: must be called while isEditMode === true
      resetLayout: () =>
        set((s) => {
          if (!s.isEditMode) return s;
          return {
            draftLayout: {
              visibleKpis: [...DEFAULT_LAYOUT.visibleKpis],
              visibleWidgets: [...DEFAULT_LAYOUT.visibleWidgets],
            },
          };
        }),

      draftToggleWidget: (id) =>
        set((s) => {
          if (!s.draftLayout) return s;
          const visible = s.draftLayout.visibleWidgets;
          const next = visible.includes(id)
            ? visible.filter((w) => w !== id)
            : [...visible, id];
          return { draftLayout: { ...s.draftLayout, visibleWidgets: next } };
        }),

      draftMoveWidget: (id, dir) =>
        set((s) => {
          if (!s.draftLayout) return s;
          const arr = [...s.draftLayout.visibleWidgets];
          const idx = arr.indexOf(id);
          if (idx === -1) return s;
          const swapIdx = dir === 'up' ? idx - 1 : idx + 1;
          if (swapIdx < 0 || swapIdx >= arr.length) return s;
          [arr[idx], arr[swapIdx]] = [arr[swapIdx], arr[idx]];
          return { draftLayout: { ...s.draftLayout, visibleWidgets: arr } };
        }),

      draftToggleKpi: (id) =>
        set((s) => {
          if (!s.draftLayout) return s;
          const visible = s.draftLayout.visibleKpis;
          if (visible.includes(id)) {
            if (visible.length <= 3) return s; // minimum 3
            return { draftLayout: { ...s.draftLayout, visibleKpis: visible.filter((k) => k !== id) } };
          } else {
            if (visible.length >= 6) return s; // maximum 6
            // preserve order from ALL_KPI_IDS
            const next = ALL_KPI_IDS.filter((k) => visible.includes(k) || k === id);
            return { draftLayout: { ...s.draftLayout, visibleKpis: next } };
          }
        }),
    }),
    {
      name: 'cp-overview-layout',
      storage: createJSONStorage(() => ({
        getItem: (name) => localStorage.getItem(`${name}::${getTenantScope()}`),
        setItem: (name, value) => localStorage.setItem(`${name}::${getTenantScope()}`, value),
        removeItem: (name) => localStorage.removeItem(`${name}::${getTenantScope()}`),
      })),
      partialize: (s) => ({ layout: s.layout }),
    }
  )
);
