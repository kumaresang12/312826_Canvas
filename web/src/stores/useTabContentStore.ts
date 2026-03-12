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
  journeyId: string | null;
  title: string | null;
  journeyStatus: string | null;
  /** True after chat history for this tab has been loaded at least once (API or local bootstrap). */
  historyHydrated: boolean;
  /** True after journey draft for this tab has been loaded or explicitly restored from cache. */
  draftHydrated: boolean;
  canvasDocument: StrategyFlowDocument | null;
  chatHistory: ChatMessage[];
  /** Step execution statuses from the session API; used to restore step progress badges on tab switch. */
  journeyStepStatuses: ReadonlyArray<{
    step_index: number;
    status: string;
    step_uuid?: string;
  }> | null;
  metadataFormValues: PersistedMetadataValuesByInstance;
  updatedAt: number;
}

export interface TabSessionSnapshot {
  projectId?: string | null;
  journeyId?: string | null;
  title?: string | null;
  journeyStatus?: string | null;
  historyHydrated?: boolean;
  draftHydrated?: boolean;
}

interface TabContentStore {
  contentByChatId: Record<string, TabContentState>;
  ensureTabContent: (chatSessionId: string) => void;
  removeTabContent: (chatSessionId: string) => void;
  setCanvasDocument: (chatSessionId: string, canvasDocument: StrategyFlowDocument | null) => void;
  getCanvasDocument: (chatSessionId: string) => StrategyFlowDocument | null;
  setChatHistory: (chatSessionId: string, chatHistory: ChatMessage[]) => void;
  getChatHistory: (chatSessionId: string) => ChatMessage[];
  setSessionSnapshot: (chatSessionId: string, snapshot: TabSessionSnapshot) => void;
  getSessionSnapshot: (chatSessionId: string) => TabSessionSnapshot | null;
  setMetadataFormValues: (
    chatSessionId: string,
    metadataFormValues: PersistedMetadataValuesByInstance
  ) => void;
  getMetadataFormValues: (chatSessionId: string) => PersistedMetadataValuesByInstance;
  setJourneyStepStatuses: (
    chatSessionId: string,
    statuses: ReadonlyArray<{ step_index: number; status: string; step_uuid?: string }> | null
  ) => void;
}

const createEmptyTabContent = (chatSessionId: string): TabContentState => ({
  chatSessionId,
  projectId: null,
  journeyId: null,
  title: null,
  journeyStatus: null,
  historyHydrated: false,
  draftHydrated: false,
  canvasDocument: null,
  chatHistory: [],
  journeyStepStatuses: null,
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
            draftHydrated: existing.draftHydrated || canvasDocument !== null,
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

  setSessionSnapshot: (chatSessionId, snapshot) => {
    set((state) => {
      const existing = state.contentByChatId[chatSessionId] ?? createEmptyTabContent(chatSessionId);
      return {
        contentByChatId: {
          ...state.contentByChatId,
          [chatSessionId]: {
            ...existing,
            projectId: snapshot.projectId !== undefined ? snapshot.projectId : existing.projectId,
            journeyId: snapshot.journeyId !== undefined ? snapshot.journeyId : existing.journeyId,
            title: snapshot.title !== undefined ? snapshot.title : existing.title,
            journeyStatus:
              snapshot.journeyStatus !== undefined
                ? snapshot.journeyStatus
                : existing.journeyStatus,
            historyHydrated:
              snapshot.historyHydrated !== undefined
                ? snapshot.historyHydrated
                : existing.historyHydrated,
            draftHydrated:
              snapshot.draftHydrated !== undefined
                ? snapshot.draftHydrated
                : existing.draftHydrated,
            updatedAt: Date.now(),
          },
        },
      };
    });
  },

  getSessionSnapshot: (chatSessionId) => {
    const existing = get().contentByChatId[chatSessionId];
    if (!existing) return null;
    return {
      projectId: existing.projectId,
      journeyId: existing.journeyId,
      title: existing.title,
      journeyStatus: existing.journeyStatus,
      historyHydrated: existing.historyHydrated,
      draftHydrated: existing.draftHydrated,
    };
  },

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

  setJourneyStepStatuses: (chatSessionId, statuses) => {
    set((state) => {
      const existing = state.contentByChatId[chatSessionId] ?? createEmptyTabContent(chatSessionId);
      return {
        contentByChatId: {
          ...state.contentByChatId,
          [chatSessionId]: {
            ...existing,
            journeyStepStatuses: statuses,
            updatedAt: Date.now(),
          },
        },
      };
    });
  },
}));
