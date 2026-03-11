import { create } from 'zustand';

import type { ChatMessage } from '../hooks/useSession';
import type { StrategyFlowDocument } from '../utils/journeyFlowTypes';

export type PersistedMetadataFieldValue = string | string[];
export type PersistedMetadataValuesByInstance = Record<
  string,
  Record<string, PersistedMetadataFieldValue>
>;

export interface TabContentState {
  chatSessionId: string;
  projectId: string | null;
  canvasDocument: StrategyFlowDocument | null;
  chatHistory: ChatMessage[];
  metadataFormValues: PersistedMetadataValuesByInstance;
  updatedAt: number;
}

interface TabContentStore {
  contentByChatId: Record<string, TabContentState>;
  ensureTabContent: (chatSessionId: string) => void;
  removeTabContent: (chatSessionId: string) => void;
  setCanvasDocument: (chatSessionId: string, canvasDocument: StrategyFlowDocument | null) => void;
  getCanvasDocument: (chatSessionId: string) => StrategyFlowDocument | null;
  setChatHistory: (chatSessionId: string, chatHistory: ChatMessage[]) => void;
  getChatHistory: (chatSessionId: string) => ChatMessage[];
  setMetadataFormValues: (
    chatSessionId: string,
    metadataFormValues: PersistedMetadataValuesByInstance
  ) => void;
  getMetadataFormValues: (chatSessionId: string) => PersistedMetadataValuesByInstance;
}

const createEmptyTabContent = (chatSessionId: string): TabContentState => ({
  chatSessionId,
  projectId: null,
  canvasDocument: null,
  chatHistory: [],
  metadataFormValues: {},
  updatedAt: Date.now(),
});

export const useTabContentStore = create<TabContentStore>((set, get) => ({
  contentByChatId: {},

  ensureTabContent: (chatSessionId) => {
    set((state) => {
      if (state.contentByChatId[chatSessionId]) return state;
      return {
        contentByChatId: {
          ...state.contentByChatId,
          [chatSessionId]: createEmptyTabContent(chatSessionId),
        },
      };
    });
  },

  removeTabContent: (chatSessionId) => {
    set((state) => {
      if (!(chatSessionId in state.contentByChatId)) return state;
      const next = { ...state.contentByChatId };
      delete next[chatSessionId];
      return { contentByChatId: next };
    });
  },

  setCanvasDocument: (chatSessionId, canvasDocument) => {
    set((state) => {
      const existing = state.contentByChatId[chatSessionId] ?? createEmptyTabContent(chatSessionId);
      return {
        contentByChatId: {
          ...state.contentByChatId,
          [chatSessionId]: {
            ...existing,
            canvasDocument,
            updatedAt: Date.now(),
          },
        },
      };
    });
  },

  getCanvasDocument: (chatSessionId) =>
    get().contentByChatId[chatSessionId]?.canvasDocument ?? null,

  setChatHistory: (chatSessionId, chatHistory) => {
    set((state) => {
      const existing = state.contentByChatId[chatSessionId] ?? createEmptyTabContent(chatSessionId);
      return {
        contentByChatId: {
          ...state.contentByChatId,
          [chatSessionId]: {
            ...existing,
            chatHistory,
            updatedAt: Date.now(),
          },
        },
      };
    });
  },

  getChatHistory: (chatSessionId) => get().contentByChatId[chatSessionId]?.chatHistory ?? [],

  setMetadataFormValues: (chatSessionId, metadataFormValues) => {
    set((state) => {
      const existing = state.contentByChatId[chatSessionId] ?? createEmptyTabContent(chatSessionId);
      return {
        contentByChatId: {
          ...state.contentByChatId,
          [chatSessionId]: {
            ...existing,
            metadataFormValues,
            updatedAt: Date.now(),
          },
        },
      };
    });
  },

  getMetadataFormValues: (chatSessionId) =>
    get().contentByChatId[chatSessionId]?.metadataFormValues ?? {},
}));
