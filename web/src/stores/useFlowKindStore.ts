import { create } from "zustand";

/**
 * Tracks the active flow's render-mode signal.
 *
 * `flow_name` is set from two sources:
 *  - live: the SSE consumer writes it when a `journey_source` event arrives.
 *  - resume: session-init reads `flow_metadata.flow_name` from the loaded draft.
 *
 * `isAms` is derived — true when `flow_name` is in `AMS_FLOW_NAMES`.
 * AMS flows render the AMS workspace (canvas + chat) instead of the
 * hierarchical journey view.
 */

export const AMS_FLOW_NAMES: ReadonlySet<string> = new Set(["itsm_engineering"]);

export function isAmsFlowName(flowName: string | null | undefined): boolean {
  if (!flowName) return false;
  return AMS_FLOW_NAMES.has(flowName.trim().toLowerCase());
}

interface FlowKindStore {
  flowName: string | null;
  isAms: boolean;
  setFlowName: (name: string | null) => void;
  reset: () => void;
}

export const useFlowKindStore = create<FlowKindStore>()((set) => ({
  flowName: null,
  isAms: false,
  setFlowName: (name) => {
    const normalized = name ? name.trim() : null;
    set({
      flowName: normalized,
      isAms: isAmsFlowName(normalized),
    });
  },
  reset: () => set({ flowName: null, isAms: false }),
}));
