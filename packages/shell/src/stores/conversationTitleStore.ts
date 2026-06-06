import { create } from 'zustand';

import { useConversationTitleByChatStore } from './conversationTitleByChatStore';

export interface ConversationTitleStore {
  conversationTitle: string | null;
  setConversationTitle: (title: string | null, chatSessionId?: string) => void;
  getConversationTitle: (chatSessionId?: string) => string | null;
}

export const useConversationTitleStore = create<ConversationTitleStore>((set, get) => ({
  conversationTitle: null,
  setConversationTitle: (title, chatSessionId) => {
    set({ conversationTitle: title });
    if (!chatSessionId) return;
    useConversationTitleByChatStore.getState().setTitleForChat(chatSessionId, title);
  },
  getConversationTitle: (chatSessionId) => {
    if (!chatSessionId) return get().conversationTitle;
    return useConversationTitleByChatStore.getState().getTitleForChat(chatSessionId);
  },
}));

/** Alias for drop-in replacement of useConversationTitle. */
export const useConversationTitle = useConversationTitleStore;
