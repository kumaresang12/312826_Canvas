import { create } from "zustand";

/**
 * Tracks the active flow's render-mode signal.
 *
 * `flowName` is set from two sources:
 *  - live: the SSE consumer writes it when a `journey_source` event arrives.
 *  - resume: session-init reads `flow_metadata.flow_name` from the loaded draft.
 *
 * `isCanvasWorkspace` is derived — true when `flowName` is in
 * `CANVAS_WORKSPACE_FLOW_NAMES`. Canvas-workspace flows render the
 * CanvasWorkspaceView (canvas + chat layout) instead of the default
 * hierarchical journey view.
 *
 * To onboard a new usecase, add its `flow_name` to
 * `CANVAS_WORKSPACE_FLOW_NAMES` here and to the backend constant in
 * `app/helpers/flow_kind.py::CANVAS_WORKSPACE_FLOW_NAMES`.
 */

export const CANVAS_WORKSPACE_FLOW_NAMES: ReadonlySet<string> = new Set([
  "itsm_engineering",
]);

export function isCanvasWorkspaceFlow(
  flowName: string | null | undefined,
): boolean {
  if (!flowName) return false;
  return CANVAS_WORKSPACE_FLOW_NAMES.has(flowName.trim().toLowerCase());
}

interface FlowKindStore {
  flowName: string | null;
  isCanvasWorkspace: boolean;
  setFlowName: (name: string | null) => void;
  reset: () => void;
}

export const useFlowKindStore = create<FlowKindStore>()((set) => ({
  flowName: null,
  isCanvasWorkspace: false,
  setFlowName: (name) => {
    const normalized = name ? name.trim() : null;
    set({
      flowName: normalized,
      isCanvasWorkspace: isCanvasWorkspaceFlow(normalized),
    });
  },
  reset: () => set({ flowName: null, isCanvasWorkspace: false }),
}));
