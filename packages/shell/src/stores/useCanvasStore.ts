import { create } from "zustand";

/**
 * Canvas view list with a back/forward index.
 *
 * Each view is a serialized MCP UI JSON string emitted by the BFF with
 * `placement: "canvas"`. Live sessions push views as they arrive; session
 * reloads hydrate the list from persisted `canvas_view` conversation rows.
 *
 * The active session's slice is keyed by chat session id so switching
 * sessions doesn't bleed canvas state.
 */

export interface CanvasView {
  /** Serialized MCP UI JSON — fed to McpRenderer. */
  content: string;
  /** Stable id for keying React lists; usually the conversation row id. */
  id: string;
  /** Optional correlation block from `_canvas` for tooltips / nav labels. */
  meta?: {
    step_id?: string | null;
    step_name?: string | null;
    ordinal?: number | null;
    workflow_id?: string | null;
    kind?: string | null;
  };
}

interface CanvasStore {
  /** Ordered list of canvas views in arrival order. */
  views: CanvasView[];
  /** Index of the currently displayed view (-1 when list is empty). */
  currentIndex: number;
  /** Append a new view and jump to it. */
  push: (view: CanvasView) => void;
  /** Replace the whole list (used on session hydration). */
  hydrate: (views: CanvasView[]) => void;
  /** Move pointer one step backward, no-op at index 0. */
  goBack: () => void;
  /** Move pointer one step forward, no-op at the latest. */
  goForward: () => void;
  /** Jump to a specific index, clamped. */
  setIndex: (index: number) => void;
  /** Clear everything (session change, logout). */
  reset: () => void;
}

export const useCanvasStore = create<CanvasStore>()((set) => ({
  views: [],
  currentIndex: -1,
  push: (view) =>
    set((s) => {
      const nextViews = [...s.views, view];
      return { views: nextViews, currentIndex: nextViews.length - 1 };
    }),
  hydrate: (views) =>
    set(() => ({
      views,
      currentIndex: views.length === 0 ? -1 : views.length - 1,
    })),
  goBack: () =>
    set((s) => ({
      currentIndex: Math.max(0, s.currentIndex - 1),
    })),
  goForward: () =>
    set((s) => ({
      currentIndex: Math.min(s.views.length - 1, s.currentIndex + 1),
    })),
  setIndex: (index) =>
    set((s) => ({
      currentIndex: Math.max(-1, Math.min(s.views.length - 1, index)),
    })),
  reset: () => set({ views: [], currentIndex: -1 }),
}));

/** Derived helper: the view currently shown, or null. */
export function getCurrentCanvasView(): CanvasView | null {
  const { views, currentIndex } = useCanvasStore.getState();
  if (currentIndex < 0 || currentIndex >= views.length) return null;
  return views[currentIndex] ?? null;
}
