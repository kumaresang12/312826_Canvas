import { create } from 'zustand';

import type { RightPanelContentProps } from '../contexts/RightPanelContext';
import type { ChatMessage } from '../hooks/useSession';
import type { StrategyFlowDocument } from '../utils/journeyFlowTypes';

import { useTabContentStore } from './useTabContentStore';
import { useTabUiStore, type ProjectConfigPanelMode } from './useTabUiStore';

export interface TabMetadata {
  chatSessionId: string;
  projectId: string | null;
  canvasDocument: StrategyFlowDocument | null;
  chatHistory: ChatMessage[];
  /** ID of the journey version currently active in this tab. Null = live/working mode (no version peek). Resets to null on page refresh (in-memory only — by design). */
  activeVersionId: string | null;
  /** Sequential version number (version_seq) of the active journey version. Used by the status bar to show "V{n}". */
  activeVersionSeq: number | null;
  /** True when the user is peeking a version (View) — canvas + chat are read-only. */
  isVersionViewMode: boolean;
  /** True when the version history panel is open (clock icon toggled). */
  isVersionHistoryOpen: boolean;
  ui: {
    isProjectConfigOpen: boolean;
    projectConfigMode: ProjectConfigPanelMode;
    isPreviewPanelOpen: boolean;
    stepConfig?: RightPanelContentProps;
  };
  updatedAt: number;
}

export interface TabMetadataStore {
  tabs: Record<string, TabMetadata>;
  ensureTabMetadata: (chatSessionId: string) => void;
  removeTabMetadata: (chatSessionId: string) => void;
  setCanvasDocument: (chatSessionId: string, canvasDocument: StrategyFlowDocument | null) => void;
  getCanvasDocument: (chatSessionId: string) => StrategyFlowDocument | null;
  setChatHistory: (chatSessionId: string, chatHistory: ChatMessage[]) => void;
  getChatHistory: (chatSessionId: string) => ChatMessage[];
  setActiveVersionId: (chatSessionId: string, versionId: string | null) => void;
  setActiveVersionSeq: (chatSessionId: string, seq: number | null) => void;
  setIsVersionViewMode: (chatSessionId: string, isVersionViewMode: boolean) => void;
  setIsVersionHistoryOpen: (chatSessionId: string, isVersionHistoryOpen: boolean) => void;
  setProjectConfigOpen: (chatSessionId: string, isProjectConfigOpen: boolean) => void;
  setProjectConfigMode: (chatSessionId: string, projectConfigMode: ProjectConfigPanelMode) => void;
  setPreviewPanelOpen: (chatSessionId: string, isPreviewPanelOpen: boolean) => void;
  setStepConfig: (chatSessionId: string, stepConfig?: RightPanelContentProps) => void;
}

const createEmptyTabMetadata = (chatSessionId: string): TabMetadata => ({
  chatSessionId,
  projectId: null,
  canvasDocument: null,
  chatHistory: [],
  activeVersionId: null,
  activeVersionSeq: null,
  isVersionViewMode: false,
  isVersionHistoryOpen: false,
  ui: {
    isProjectConfigOpen: false,
    projectConfigMode: 'save',
    isPreviewPanelOpen: false,
    stepConfig: undefined,
  },
  updatedAt: Date.now(),
});

export const useTabMetadataStore = create<TabMetadataStore>((set, get) => ({
  tabs: {},

  ensureTabMetadata: (chatSessionId) => {
    useTabContentStore.getState().ensureTabContent(chatSessionId);
    useTabUiStore.getState().ensureTabUi(chatSessionId);
    set((state) => {
      if (state.tabs[chatSessionId]) {
        return state;
      }
      return {
        tabs: {
          ...state.tabs,
          [chatSessionId]: createEmptyTabMetadata(chatSessionId),
        },
      };
    });
  },

  removeTabMetadata: (chatSessionId) => {
    useTabContentStore.getState().removeTabContent(chatSessionId);
    useTabUiStore.getState().removeTabUi(chatSessionId);
    set((state) => {
      if (!(chatSessionId in state.tabs)) {
        return state;
      }
      const next = { ...state.tabs };
      delete next[chatSessionId];
      return { tabs: next };
    });
  },

  setCanvasDocument: (chatSessionId, canvasDocument) => {
    useTabContentStore.getState().setCanvasDocument(chatSessionId, canvasDocument);
    set((state) => {
      const existing = state.tabs[chatSessionId] ?? createEmptyTabMetadata(chatSessionId);
      return {
        tabs: {
          ...state.tabs,
          [chatSessionId]: {
            ...existing,
            canvasDocument,
            updatedAt: Date.now(),
          },
        },
      };
    });
  },

  getCanvasDocument: (chatSessionId) => get().tabs[chatSessionId]?.canvasDocument ?? null,

  setChatHistory: (chatSessionId, chatHistory) => {
    useTabContentStore.getState().setChatHistory(chatSessionId, chatHistory);
    set((state) => {
      const existing = state.tabs[chatSessionId] ?? createEmptyTabMetadata(chatSessionId);
      return {
        tabs: {
          ...state.tabs,
          [chatSessionId]: {
            ...existing,
            chatHistory,
            updatedAt: Date.now(),
          },
        },
      };
    });
  },

  getChatHistory: (chatSessionId) => get().tabs[chatSessionId]?.chatHistory ?? [],

  setActiveVersionId: (chatSessionId, versionId) => {
    set((state) => {
      const existing = state.tabs[chatSessionId] ?? createEmptyTabMetadata(chatSessionId);
      return {
        tabs: {
          ...state.tabs,
          [chatSessionId]: {
            ...existing,
            activeVersionId: versionId,
            updatedAt: Date.now(),
          },
        },
      };
    });
  },

  setActiveVersionSeq: (chatSessionId, seq) => {
    set((state) => {
      const existing = state.tabs[chatSessionId] ?? createEmptyTabMetadata(chatSessionId);
      return {
        tabs: {
          ...state.tabs,
          [chatSessionId]: {
            ...existing,
            activeVersionSeq: seq,
            updatedAt: Date.now(),
          },
        },
      };
    });
  },

  setIsVersionViewMode: (chatSessionId, isVersionViewMode) => {
    set((state) => {
      const existing = state.tabs[chatSessionId] ?? createEmptyTabMetadata(chatSessionId);
      return {
        tabs: {
          ...state.tabs,
          [chatSessionId]: {
            ...existing,
            isVersionViewMode,
            updatedAt: Date.now(),
          },
        },
      };
    });
  },

  setIsVersionHistoryOpen: (chatSessionId, isVersionHistoryOpen) => {
    set((state) => {
      const existing = state.tabs[chatSessionId] ?? createEmptyTabMetadata(chatSessionId);
      return {
        tabs: {
          ...state.tabs,
          [chatSessionId]: {
            ...existing,
            isVersionHistoryOpen,
            updatedAt: Date.now(),
          },
        },
      };
    });
  },

  setProjectConfigOpen: (chatSessionId, isProjectConfigOpen) => {
    useTabUiStore.getState().setProjectConfigOpen(chatSessionId, isProjectConfigOpen);
    set((state) => {
      const existing = state.tabs[chatSessionId] ?? createEmptyTabMetadata(chatSessionId);
      return {
        tabs: {
          ...state.tabs,
          [chatSessionId]: {
            ...existing,
            ui: {
              ...existing.ui,
              isProjectConfigOpen,
            },
            updatedAt: Date.now(),
          },
        },
      };
    });
  },

  setProjectConfigMode: (chatSessionId, projectConfigMode) => {
    useTabUiStore.getState().setProjectConfigMode(chatSessionId, projectConfigMode);
    set((state) => {
      const existing = state.tabs[chatSessionId] ?? createEmptyTabMetadata(chatSessionId);
      return {
        tabs: {
          ...state.tabs,
          [chatSessionId]: {
            ...existing,
            ui: {
              ...existing.ui,
              projectConfigMode,
            },
            updatedAt: Date.now(),
          },
        },
      };
    });
  },

  setPreviewPanelOpen: (chatSessionId, isPreviewPanelOpen) => {
    useTabUiStore.getState().setPreviewPanelOpen(chatSessionId, isPreviewPanelOpen);
    set((state) => {
      const existing = state.tabs[chatSessionId] ?? createEmptyTabMetadata(chatSessionId);
      return {
        tabs: {
          ...state.tabs,
          [chatSessionId]: {
            ...existing,
            ui: {
              ...existing.ui,
              isPreviewPanelOpen,
            },
            updatedAt: Date.now(),
          },
        },
      };
    });
  },

  setStepConfig: (chatSessionId, stepConfig) => {
    useTabUiStore.getState().setStepConfig(chatSessionId, stepConfig);
    set((state) => {
      const existing = state.tabs[chatSessionId] ?? createEmptyTabMetadata(chatSessionId);
      return {
        tabs: {
          ...state.tabs,
          [chatSessionId]: {
            ...existing,
            ui: {
              ...existing.ui,
              stepConfig,
            },
            updatedAt: Date.now(),
          },
        },
      };
    });
  },
}));
