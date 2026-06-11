import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface ConversationTitleByChatStore {
  titleByChatId: Record<string, string>;
  setTitleForChat: (chatSessionId: string, title: string | null) => void;
  getTitleForChat: (chatSessionId?: string) => string | null;
  clearTitleForChat: (chatSessionId: string) => void;
}

export const useConversationTitleByChatStore = create<ConversationTitleByChatStore>()(
  persist(
  (set, get) => ({
  titleByChatId: {},

  setTitleForChat: (chatSessionId, title) => {
    const trimmed = title?.trim() ?? '';
    if (!chatSessionId) return;

    set((state) => {
      if (!trimmed) {
        if (!(chatSessionId in state.titleByChatId)) return state;
        const next = { ...state.titleByChatId };
        delete next[chatSessionId];
        return { titleByChatId: next };
      }

      if (state.titleByChatId[chatSessionId] === trimmed) return state;
      return {
        titleByChatId: {
          ...state.titleByChatId,
          [chatSessionId]: trimmed,
        },
      };
    });
  },

  getTitleForChat: (chatSessionId) => {
    if (!chatSessionId) return null;
    return get().titleByChatId[chatSessionId] ?? null;
  },

  clearTitleForChat: (chatSessionId) => {
    set((state) => {
      if (!(chatSessionId in state.titleByChatId)) return state;
      const next = { ...state.titleByChatId };
      delete next[chatSessionId];
      return { titleByChatId: next };
    });
  },
  }),
  {
    name: 'canvas-conversation-titles',
    storage: createJSONStorage(() => sessionStorage),
  },
));
