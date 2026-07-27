import { create } from 'zustand';

import type {
  CollabStepAccessFromApi,
  VisualizationApiResponse,
} from '../api/session-api';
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
  /** Template owning this session, if this is a template chat. */
  templateId: string | null;
  chatType: string | null;
  collab: CollabStepAccessFromApi[] | null;
  title: string | null;
  journeyStatus: string | null;
  historyAgentValue: 'Agent' | 'Ask' | null;
  historyModelValue: string | null;
  /** DB UUID of the chat-history context boundary message, if one has been set. */
  boundaryMessageId: string | null;
  /** UI message id currently marked as the selected context boundary in this tab. */
  boundaryUiMessageId: string | null;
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
  markdownPreviewByStepUuid: Record<string, VisualizationApiResponse>;
  markdownNoPreviewByStepUuid: Record<string, boolean>;
  askModeMarkdown: { markdown: string; title: string } | null;
  updatedAt: number;
}

export interface TabSessionSnapshot {
  projectId?: string | null;
  journeyId?: string | null;
  templateId?: string | null;
  chatType?: string | null;
  collab?: CollabStepAccessFromApi[] | null;
  title?: string | null;
  journeyStatus?: string | null;
  historyAgentValue?: 'Agent' | 'Ask' | null;
  historyModelValue?: string | null;
  boundaryMessageId?: string | null;
  boundaryUiMessageId?: string | null;
  historyHydrated?: boolean;
  draftHydrated?: boolean;
  flowName?: string | null;
}

interface TabContentStore {
  contentByChatId: Record<string, TabContentState>;
  /** Timestamp trigger to refresh session lists in UI (e.g., when execution completes) */
  sessionListRefreshTrigger: number;
  /** Call this to trigger session list refresh in components like Sidebar */
  triggerSessionListRefresh: () => void;
  ensureTabContent: (chatSessionId: string) => void;
  removeTabContent: (chatSessionId: string) => void;
  setCanvasDocument: (chatSessionId: string, canvasDocument: StrategyFlowDocument | null) => void;
  getCanvasDocument: (chatSessionId: string) => StrategyFlowDocument | null;
  setChatHistory: (chatSessionId: string, chatHistory: ChatMessage[]) => void;
  getChatHistory: (chatSessionId: string) => ChatMessage[];
  setSessionSnapshot: (chatSessionId: string, snapshot: TabSessionSnapshot) => void;
  getSessionSnapshot: (chatSessionId: string) => TabSessionSnapshot | null;
  setBoundaryMessageId: (chatSessionId: string, boundaryMessageId: string | null) => void;
  setBoundaryUiMessageId: (chatSessionId: string, boundaryUiMessageId: string | null) => void;
  getBoundaryUiMessageId: (chatSessionId: string) => string | null;
  setMetadataFormValues: (
    chatSessionId: string,
    metadataFormValues: PersistedMetadataValuesByInstance
  ) => void;
  getMetadataFormValues: (chatSessionId: string) => PersistedMetadataValuesByInstance;
  setAskModeMarkdown: (chatSessionId: string, value: { markdown: string; title: string } | null) => void;
  setJourneyStepStatuses: (
    chatSessionId: string,
    statuses: ReadonlyArray<{ step_index: number; status: string; step_uuid?: string }> | null
  ) => void;
  setMarkdownPreviewForStep: (
    chatSessionId: string,
    stepUuid: string,
    markdownPreview: VisualizationApiResponse
  ) => void;
  getMarkdownPreviewForStep: (
    chatSessionId: string,
    stepUuid: string
  ) => VisualizationApiResponse | null;
  setNoMarkdownPreviewForStep: (
    chatSessionId: string,
    stepUuid: string,
    noPreview: boolean
  ) => void;
  getNoMarkdownPreviewForStep: (chatSessionId: string, stepUuid: string) => boolean;
  /** Remove a step's cached markdown preview so it is re-fetched on next render (e.g. after backfill). */
  clearMarkdownPreviewForStep: (chatSessionId: string, stepUuid: string) => void;
  /** Clear all cached tab content (e.g. when navigating home from playground) */
  clearAll: () => void;
}

const createEmptyTabContent = (chatSessionId: string): TabContentState => ({
  chatSessionId,
  projectId: null,
  journeyId: null,
  templateId: null,
  chatType: null,
  collab: null,
  title: null,
  journeyStatus: null,
  historyAgentValue: null,
  historyModelValue: null,
  boundaryMessageId: null,
  boundaryUiMessageId: null,
  historyHydrated: false,
  draftHydrated: false,
  canvasDocument: null,
  chatHistory: [],
  journeyStepStatuses: null,
  metadataFormValues: {},
  markdownPreviewByStepUuid: {},
  markdownNoPreviewByStepUuid: {},
  askModeMarkdown: null,
  updatedAt: Date.now(),
});

export const useTabContentStore = create<TabContentStore>((set, get) => ({
  contentByChatId: {},
  sessionListRefreshTrigger: 0,

  clearAll: () => {
    set({ contentByChatId: {} });
  },

  triggerSessionListRefresh: () => {
    set({ sessionListRefreshTrigger: Date.now() });
  },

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
            templateId:
              snapshot.templateId !== undefined
                ? snapshot.templateId
                : existing.templateId,
            chatType: snapshot.chatType !== undefined ? snapshot.chatType : existing.chatType,
            collab: snapshot.collab !== undefined ? snapshot.collab : existing.collab,
            title: snapshot.title !== undefined ? snapshot.title : existing.title,
            journeyStatus:
              snapshot.journeyStatus !== undefined
                ? snapshot.journeyStatus
                : existing.journeyStatus,
            historyAgentValue:
              snapshot.historyAgentValue !== undefined
                ? snapshot.historyAgentValue
                : existing.historyAgentValue,
            historyModelValue:
              snapshot.historyModelValue !== undefined
                ? snapshot.historyModelValue
                : existing.historyModelValue,
            boundaryMessageId:
              snapshot.boundaryMessageId !== undefined
                ? snapshot.boundaryMessageId
                : existing.boundaryMessageId,
            boundaryUiMessageId:
              snapshot.boundaryUiMessageId !== undefined
                ? snapshot.boundaryUiMessageId
                : existing.boundaryUiMessageId,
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
      templateId: existing.templateId,
      chatType: existing.chatType,
      collab: existing.collab,
      title: existing.title,
      journeyStatus: existing.journeyStatus,
      historyAgentValue: existing.historyAgentValue,
      historyModelValue: existing.historyModelValue,
      boundaryMessageId: existing.boundaryMessageId,
      boundaryUiMessageId: existing.boundaryUiMessageId,
      historyHydrated: existing.historyHydrated,
      draftHydrated: existing.draftHydrated,
    };
  },

  setBoundaryMessageId: (chatSessionId, boundaryMessageId) => {
    set((state) => {
      const existing = state.contentByChatId[chatSessionId] ?? createEmptyTabContent(chatSessionId);
      return {
        contentByChatId: {
          ...state.contentByChatId,
          [chatSessionId]: { ...existing, boundaryMessageId, updatedAt: Date.now() },
        },
      };
    });
  },

  setBoundaryUiMessageId: (chatSessionId, boundaryUiMessageId) => {
    set((state) => {
      const existing = state.contentByChatId[chatSessionId] ?? createEmptyTabContent(chatSessionId);
      return {
        contentByChatId: {
          ...state.contentByChatId,
          [chatSessionId]: { ...existing, boundaryUiMessageId, updatedAt: Date.now() },
        },
      };
    });
  },

  getBoundaryUiMessageId: (chatSessionId) =>
    get().contentByChatId[chatSessionId]?.boundaryUiMessageId ?? null,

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

  setAskModeMarkdown: (chatSessionId, value) => {
    set((state) => {
      const existing = state.contentByChatId[chatSessionId] ?? createEmptyTabContent(chatSessionId);
      return {
        contentByChatId: {
          ...state.contentByChatId,
          [chatSessionId]: { ...existing, askModeMarkdown: value, updatedAt: Date.now() },
        },
      };
    });
  },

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

  setMarkdownPreviewForStep: (chatSessionId, stepUuid, markdownPreview) => {
    set((state) => {
      if (!stepUuid) return state;
      const existing = state.contentByChatId[chatSessionId] ?? createEmptyTabContent(chatSessionId);
      return {
        contentByChatId: {
          ...state.contentByChatId,
          [chatSessionId]: {
            ...existing,
            markdownPreviewByStepUuid: {
              ...existing.markdownPreviewByStepUuid,
              [stepUuid]: markdownPreview,
            },
            markdownNoPreviewByStepUuid: {
              ...existing.markdownNoPreviewByStepUuid,
              [stepUuid]: false,
            },
            updatedAt: Date.now(),
          },
        },
      };
    });
  },

  getMarkdownPreviewForStep: (chatSessionId, stepUuid) => {
    if (!stepUuid) return null;
    return get().contentByChatId[chatSessionId]?.markdownPreviewByStepUuid[stepUuid] ?? null;
  },

  setNoMarkdownPreviewForStep: (chatSessionId, stepUuid, noPreview) => {
    set((state) => {
      if (!stepUuid) return state;
      const existing = state.contentByChatId[chatSessionId] ?? createEmptyTabContent(chatSessionId);
      return {
        contentByChatId: {
          ...state.contentByChatId,
          [chatSessionId]: {
            ...existing,
            markdownNoPreviewByStepUuid: {
              ...existing.markdownNoPreviewByStepUuid,
              [stepUuid]: noPreview,
            },
            updatedAt: Date.now(),
          },
        },
      };
    });
  },

  getNoMarkdownPreviewForStep: (chatSessionId, stepUuid) => {
    if (!stepUuid) return false;
    return get().contentByChatId[chatSessionId]?.markdownNoPreviewByStepUuid[stepUuid] ?? false;
  },

  clearMarkdownPreviewForStep: (chatSessionId, stepUuid) => {
    set((state) => {
      if (!stepUuid) return state;
      const existing = state.contentByChatId[chatSessionId];
      if (!existing) return state;
      const { [stepUuid]: _removed, ...remainingPreviews } = existing.markdownPreviewByStepUuid;
      const { [stepUuid]: _removedNo, ...remainingNoPreviews } = existing.markdownNoPreviewByStepUuid;
      return {
        contentByChatId: {
          ...state.contentByChatId,
          [chatSessionId]: {
            ...existing,
            markdownPreviewByStepUuid: remainingPreviews,
            markdownNoPreviewByStepUuid: remainingNoPreviews,
            updatedAt: Date.now(),
          },
        },
      };
    });
  },
}));
