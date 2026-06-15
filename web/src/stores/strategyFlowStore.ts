import { create } from 'zustand';

import type { StrategyFlowDocument } from '../utils/journeyFlowTypes';
import {
  getEmptyStrategyFlowDocument,
  normalizeStrategyFlowDocument,
  parseAndValidateStrategyFlow,
} from '../utils/journeyFlowTypes';

export interface StrategyFlowStore {
  document: StrategyFlowDocument | null;
  flowRevision: number;
  documentFreeze: boolean;
  /** Step IDs whose sub-steps are collapsed in the diagram view. */
  collapsedStepIds: Set<string>;
  setDocument: (doc: StrategyFlowDocument | null) => void;
  setDocumentFreeze: (freeze: boolean) => void;
  updateDocument: (updater: (prev: StrategyFlowDocument) => StrategyFlowDocument) => void;
  getDocumentOrEmpty: () => StrategyFlowDocument;
  /** Toggle collapse/expand of sub-steps for a step in the diagram view. */
  toggleStepCollapsed: (stepId: string) => void;
  /** Load and set document from chat/API payload; no-op when document is frozen. */
  loadStrategyFlowFromChat: (doc: StrategyFlowDocument) => void;
}

export const useStrategyFlowStore = create<StrategyFlowStore>((set, get) => ({
  document: null,
  flowRevision: 0,
  documentFreeze: false,
  collapsedStepIds: new Set<string>(),

  setDocument: (doc) => {
    console.log(
      '[🔴 STRATEGY_FLOW] setDocument called',
      {
        hasDoc: doc != null,
        docPhasesCount: doc?.phases?.length ?? 0,
        flowRevision: 'incrementing',
        stack: new Error().stack?.split('\n').slice(0, 5).join('\n'),
      }
    );
    return set((state) => ({ document: doc, flowRevision: state.flowRevision + 1 }));
  },

  toggleStepCollapsed: (stepId) =>
    set((state) => {
      const next = new Set(state.collapsedStepIds);
      if (next.has(stepId)) next.delete(stepId);
      else next.add(stepId);
      return { collapsedStepIds: next };
    }),

  setDocumentFreeze: (freeze) => set({ documentFreeze: freeze }),

  updateDocument: (updater) =>
    set((state) => {
      if (state.document == null) return state;
      try {
        return { document: updater(state.document) };
      } catch {
        return state;
      }
    }),

  getDocumentOrEmpty: () => get().document ?? getEmptyStrategyFlowDocument(),

  loadStrategyFlowFromChat: (doc) => {
    const { documentFreeze, setDocument } = get();
    console.log('[🟠 LOAD_FLOW_FROM_CHAT] Called', { 
      documentFreeze,
      hasDoc: doc != null,
      phasesCount: (doc as any)?.phases?.length ?? 0,
      stack: new Error().stack?.split('\n').slice(0, 4).join('\n'),
    });
    if (documentFreeze) {
      console.log('[🟠 LOAD_FLOW_FROM_CHAT] ⚠️  Blocked by document freeze');
      return;
    }
    const normalized = normalizeStrategyFlowDocument(doc);
    const validated = parseAndValidateStrategyFlow(normalized);
    if (validated) {
      console.log('[🟠 LOAD_FLOW_FROM_CHAT] ✅ Validated, setting document');
      setDocument(validated);
      // NOTE: Do NOT clear contentProps here. Doing so wipes the user's active step
      // panel config on every stream update, history hydration, and left-rail session
      // load, causing blank fields. The step-validation effect in Canvas.tsx already
      // handles closing the panel when the selected step no longer exists in the journey.
    } else {
      console.log('[🟠 LOAD_FLOW_FROM_CHAT] ❌ Validation failed');
    }
  },
}));

/** Hook that returns channel API (loadStrategyFlowFromChat, setDocumentFreeze) for drop-in replacement of useStrategyFlowChannel. */
export function useStrategyFlowChannel() {
  const loadStrategyFlowFromChat = useStrategyFlowStore((s) => s.loadStrategyFlowFromChat);
  const setDocumentFreeze = useStrategyFlowStore((s) => s.setDocumentFreeze);
  return { loadStrategyFlowFromChat, setDocumentFreeze };
}
