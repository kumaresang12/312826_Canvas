import { create } from 'zustand';
import { useMemo } from 'react';

import type { RightPanelContentProps } from '../contexts/RightPanelContext';

export type ProjectConfigPanelMode = 'save' | 'view';

export const DEFAULT_TAB_MODEL = 'auto';

export interface TabUiState {
  chatSessionId: string;
  isProjectConfigOpen: boolean;
  projectConfigMode: ProjectConfigPanelMode;
  isPreviewPanelOpen: boolean;
  stepConfig?: RightPanelContentProps;
  chatInputDraft: string;
  selectedAgent: string | null;
  selectedModel: string | null;
  updatedAt: number;
}

interface TabUiStore {
  uiByChatId: Record<string, TabUiState>;
  ensureTabUi: (chatSessionId: string) => void;
  removeTabUi: (chatSessionId: string) => void;
  setProjectConfigOpen: (chatSessionId: string, isProjectConfigOpen: boolean) => void;
  setProjectConfigMode: (chatSessionId: string, projectConfigMode: ProjectConfigPanelMode) => void;
  getProjectConfigMode: (chatSessionId: string) => ProjectConfigPanelMode;
  setPreviewPanelOpen: (chatSessionId: string, isPreviewPanelOpen: boolean) => void;
  getPreviewPanelOpen: (chatSessionId: string) => boolean;
  setStepConfig: (chatSessionId: string, stepConfig?: RightPanelContentProps) => void;
  setChatInputDraft: (chatSessionId: string, chatInputDraft: string) => void;
  getChatInputDraft: (chatSessionId: string) => string;
  setSelectedAgent: (chatSessionId: string, selectedAgent: string | null) => void;
  getSelectedAgent: (chatSessionId: string) => string | null;
  setSelectedModel: (chatSessionId: string, selectedModel: string | null) => void;
  getSelectedModel: (chatSessionId: string) => string | null;
}

const createEmptyTabUi = (chatSessionId: string): TabUiState => ({
  chatSessionId,
  isProjectConfigOpen: false,
  projectConfigMode: 'save',
  isPreviewPanelOpen: false,
  stepConfig: undefined,
  chatInputDraft: '',
  selectedAgent: null,
  selectedModel: null,
  updatedAt: Date.now(),
});

export const useTabUiStore = create<TabUiStore>((set, get) => ({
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

  setProjectConfigMode: (chatSessionId, projectConfigMode) => {
    set((state) => {
      const existing = state.uiByChatId[chatSessionId] ?? createEmptyTabUi(chatSessionId);
      return {
        uiByChatId: {
          ...state.uiByChatId,
          [chatSessionId]: {
            ...existing,
            projectConfigMode,
            updatedAt: Date.now(),
          },
        },
      };
    });
  },

  getProjectConfigMode: (chatSessionId) => {
    return get().uiByChatId[chatSessionId]?.projectConfigMode ?? 'save';
  },

  setPreviewPanelOpen: (chatSessionId, isPreviewPanelOpen) => {
    set((state) => {
      const existing = state.uiByChatId[chatSessionId] ?? createEmptyTabUi(chatSessionId);
      return {
        uiByChatId: {
          ...state.uiByChatId,
          [chatSessionId]: {
            ...existing,
            isPreviewPanelOpen,
            updatedAt: Date.now(),
          },
        },
      };
    });
  },

  getPreviewPanelOpen: (chatSessionId) => {
    return get().uiByChatId[chatSessionId]?.isPreviewPanelOpen ?? false;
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

  setChatInputDraft: (chatSessionId, chatInputDraft) => {
    set((state) => {
      const existing = state.uiByChatId[chatSessionId] ?? createEmptyTabUi(chatSessionId);
      return {
        uiByChatId: {
          ...state.uiByChatId,
          [chatSessionId]: {
            ...existing,
            chatInputDraft,
            updatedAt: Date.now(),
          },
        },
      };
    });
  },

  getChatInputDraft: (chatSessionId) => {
    return get().uiByChatId[chatSessionId]?.chatInputDraft ?? '';
  },

  setSelectedAgent: (chatSessionId, selectedAgent) => {
    set((state) => {
      const existing = state.uiByChatId[chatSessionId] ?? createEmptyTabUi(chatSessionId);
      return {
        uiByChatId: {
          ...state.uiByChatId,
          [chatSessionId]: {
            ...existing,
            selectedAgent,
            updatedAt: Date.now(),
          },
        },
      };
    });
  },

  getSelectedAgent: (chatSessionId) => {
    return get().uiByChatId[chatSessionId]?.selectedAgent ?? null;
  },

  setSelectedModel: (chatSessionId, selectedModel) => {
    set((state) => {
      const existing = state.uiByChatId[chatSessionId] ?? createEmptyTabUi(chatSessionId);
      return {
        uiByChatId: {
          ...state.uiByChatId,
          [chatSessionId]: {
            ...existing,
            selectedModel,
            updatedAt: Date.now(),
          },
        },
      };
    });
  },

  getSelectedModel: (chatSessionId) => {
    return get().uiByChatId[chatSessionId]?.selectedModel ?? null;
  },
}));

export function resolveTabSelectedModelValue(
  storedModel: string | null | undefined,
  seedModel?: string,
): string {
  const stored = storedModel?.trim();
  if (stored) return stored;
  const seed = seedModel?.trim();
  if (seed) return seed;
  return DEFAULT_TAB_MODEL;
}

/** Read the selected model for one chat tab without cross-tab re-renders. */
export function useTabSelectedModel(
  chatSessionId: string | undefined,
  seedModel?: string,
): string {
  const storedModel = useTabUiStore((state) =>
    chatSessionId ? state.uiByChatId[chatSessionId]?.selectedModel ?? null : null,
  );

  return useMemo(
    () => resolveTabSelectedModelValue(storedModel, seedModel),
    [storedModel, seedModel],
  );
}
