import { create } from 'zustand';

import { useRightPanelStore } from './rightPanelStore';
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
  setDocument: (doc: StrategyFlowDocument | null) => void;
  setDocumentFreeze: (freeze: boolean) => void;
  updateDocument: (updater: (prev: StrategyFlowDocument) => StrategyFlowDocument) => void;
  getDocumentOrEmpty: () => StrategyFlowDocument;
  /** Load and set document from chat/API payload; no-op when document is frozen. */
  loadStrategyFlowFromChat: (doc: StrategyFlowDocument) => void;
}

export const useStrategyFlowStore = create<StrategyFlowStore>((set, get) => ({
  document: null,
  flowRevision: 0,
  documentFreeze: false,

  setDocument: (doc) => set((state) => ({ document: doc, flowRevision: state.flowRevision + 1 })),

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
