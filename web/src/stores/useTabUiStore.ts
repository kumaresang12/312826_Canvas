import { create } from 'zustand';

import type { RightPanelContentProps } from '../contexts/RightPanelContext';

export interface TabUiState {
  chatSessionId: string;
  isProjectConfigOpen: boolean;
  stepConfig?: RightPanelContentProps;
  updatedAt: number;
}

interface TabUiStore {
  uiByChatId: Record<string, TabUiState>;
  ensureTabUi: (chatSessionId: string) => void;
  removeTabUi: (chatSessionId: string) => void;
  setProjectConfigOpen: (chatSessionId: string, isProjectConfigOpen: boolean) => void;
  setStepConfig: (chatSessionId: string, stepConfig?: RightPanelContentProps) => void;
}

const createEmptyTabUi = (chatSessionId: string): TabUiState => ({
  chatSessionId,
  isProjectConfigOpen: false,
  stepConfig: undefined,
  updatedAt: Date.now(),
});

export const useTabUiStore = create<TabUiStore>((set) => ({
  uiByChatId: {},

  ensureTabUi: (chatSessionId) => {
    set((state) => {
      if (state.uiByChatId[chatSessionId]) return state;
      return {
        uiByChatId: {
          ...state.uiByChatId,
          [chatSessionId]: createEmptyTabUi(chatSessionId),
        },
      };
    });
  },

  removeTabUi: (chatSessionId) => {
    set((state) => {
      if (!(chatSessionId in state.uiByChatId)) return state;
      const next = { ...state.uiByChatId };
      delete next[chatSessionId];
      return { uiByChatId: next };
    });
  },

  setProjectConfigOpen: (chatSessionId, isProjectConfigOpen) => {
    set((state) => {
      const existing = state.uiByChatId[chatSessionId] ?? createEmptyTabUi(chatSessionId);
      return {
        uiByChatId: {
          ...state.uiByChatId,
          [chatSessionId]: {
            ...existing,
            isProjectConfigOpen,
            updatedAt: Date.now(),
          },
        },
      };
    });
  },

  setStepConfig: (chatSessionId, stepConfig) => {
    set((state) => {
      const existing = state.uiByChatId[chatSessionId] ?? createEmptyTabUi(chatSessionId);
      return {
        uiByChatId: {
          ...state.uiByChatId,
          [chatSessionId]: {
            ...existing,
            stepConfig,
            updatedAt: Date.now(),
          },
        },
      };
    });
  },
}));
