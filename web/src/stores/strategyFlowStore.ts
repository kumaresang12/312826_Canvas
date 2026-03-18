import { create } from 'zustand';

import type { StrategyFlowDocument } from '../utils/journeyFlowTypes';
import {
  getEmptyStrategyFlowDocument,
  normalizeStrategyFlowDocument,
  parseAndValidateStrategyFlow,
} from '../utils/journeyFlowTypes';

import { useRightPanelStore } from './rightPanelStore';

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

  setDocument: (doc) => set((state) => ({ document: doc, flowRevision: state.flowRevision + 1 })),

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
    if (documentFreeze) return;
    const normalized = normalizeStrategyFlowDocument(doc);
    const validated = parseAndValidateStrategyFlow(normalized);
    if (validated) {
      setDocument(validated);
      // Do not auto-open step config when loading a journey—only open on explicit step click.
      useRightPanelStore.getState().setContentProps(undefined);
    }
  },
}));

/** Hook that returns channel API (loadStrategyFlowFromChat, setDocumentFreeze) for drop-in replacement of useStrategyFlowChannel. */
export function useStrategyFlowChannel() {
  const loadStrategyFlowFromChat = useStrategyFlowStore((s) => s.loadStrategyFlowFromChat);
  const setDocumentFreeze = useStrategyFlowStore((s) => s.setDocumentFreeze);
  return { loadStrategyFlowFromChat, setDocumentFreeze };
}
