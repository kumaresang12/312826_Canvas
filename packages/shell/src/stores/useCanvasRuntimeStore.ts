import { create } from 'zustand';

import type { StrategyFlowDocument } from '../utils/journeyFlowTypes';

interface CanvasRuntimeStore {
  activeChatId: string | null;
  activeCanvasDocument: StrategyFlowDocument | null;
  setActiveChatId: (chatId: string | null) => void;
  setActiveCanvasDocument: (doc: StrategyFlowDocument | null) => void;
  resetRuntime: () => void;
}

export const useCanvasRuntimeStore = create<CanvasRuntimeStore>((set) => ({
  activeChatId: null,
  activeCanvasDocument: null,
  setActiveChatId: (chatId) => set({ activeChatId: chatId }),
  setActiveCanvasDocument: (doc) => set({ activeCanvasDocument: doc }),
  resetRuntime: () => set({ activeChatId: null, activeCanvasDocument: null }),
}));
