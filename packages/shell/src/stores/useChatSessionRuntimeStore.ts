import { create } from 'zustand';

export interface ChatSessionRuntimeState {
  chatSessionId: string;
  activeStreams: number;
  isUploadStreaming: boolean;
  streamControllerOwnerId: string | null;
  stopRequestVersion: number;
  lastUpdatedAt: number;
}

interface ChatSessionRuntimeStore {
  runtimeByChatId: Record<string, ChatSessionRuntimeState>;
  ensureRuntime: (chatSessionId: string) => void;
  setActiveStreams: (chatSessionId: string, activeStreams: number) => void;
  setUploadStreaming: (chatSessionId: string, isUploadStreaming: boolean) => void;
  setStreamControllerOwner: (chatSessionId: string, ownerId: string | null) => void;
  requestStopStream: (chatSessionId: string) => void;
  clearRuntimeIfOwner: (chatSessionId: string, ownerId: string) => void;
  clearRuntime: (chatSessionId: string) => void;
}

const createDefaultRuntime = (chatSessionId: string): ChatSessionRuntimeState => ({
  chatSessionId,
  activeStreams: 0,
  isUploadStreaming: false,
  streamControllerOwnerId: null,
  stopRequestVersion: 0,
  lastUpdatedAt: Date.now(),
});

export const useChatSessionRuntimeStore = create<ChatSessionRuntimeStore>((set) => ({
  runtimeByChatId: {},

  ensureRuntime: (chatSessionId) => {
    set((state) => {
      if (state.runtimeByChatId[chatSessionId]) return state;
      return {
        runtimeByChatId: {
          ...state.runtimeByChatId,
          [chatSessionId]: createDefaultRuntime(chatSessionId),
        },
      };
    });
  },

  setActiveStreams: (chatSessionId, activeStreams) => {
    set((state) => {
      const existing = state.runtimeByChatId[chatSessionId] ?? createDefaultRuntime(chatSessionId);
      return {
        runtimeByChatId: {
          ...state.runtimeByChatId,
          [chatSessionId]: {
            ...existing,
            activeStreams: Math.max(0, activeStreams),
            lastUpdatedAt: Date.now(),
          },
        },
      };
    });
  },

  setUploadStreaming: (chatSessionId, isUploadStreaming) => {
    set((state) => {
      const existing = state.runtimeByChatId[chatSessionId] ?? createDefaultRuntime(chatSessionId);
      return {
        runtimeByChatId: {
          ...state.runtimeByChatId,
          [chatSessionId]: {
            ...existing,
            isUploadStreaming,
            lastUpdatedAt: Date.now(),
          },
        },
      };
    });
  },

  setStreamControllerOwner: (chatSessionId, ownerId) => {
    set((state) => {
      const existing = state.runtimeByChatId[chatSessionId] ?? createDefaultRuntime(chatSessionId);
      return {
        runtimeByChatId: {
          ...state.runtimeByChatId,
          [chatSessionId]: {
            ...existing,
            streamControllerOwnerId: ownerId,
            lastUpdatedAt: Date.now(),
          },
        },
      };
    });
  },

  requestStopStream: (chatSessionId) => {
    set((state) => {
      const existing = state.runtimeByChatId[chatSessionId] ?? createDefaultRuntime(chatSessionId);
      return {
        runtimeByChatId: {
          ...state.runtimeByChatId,
          [chatSessionId]: {
            ...existing,
            stopRequestVersion: existing.stopRequestVersion + 1,
            lastUpdatedAt: Date.now(),
          },
        },
      };
    });
  },

  clearRuntimeIfOwner: (chatSessionId, ownerId) => {
    set((state) => {
      const existing = state.runtimeByChatId[chatSessionId];
      if (!existing) return state;
      if (existing.streamControllerOwnerId !== ownerId) return state;

      const next = { ...state.runtimeByChatId };
      delete next[chatSessionId];
      return { runtimeByChatId: next };
    });
  },

  clearRuntime: (chatSessionId) => {
    set((state) => {
      if (!(chatSessionId in state.runtimeByChatId)) return state;
      const next = { ...state.runtimeByChatId };
      delete next[chatSessionId];
      return { runtimeByChatId: next };
    });
  },
}));
