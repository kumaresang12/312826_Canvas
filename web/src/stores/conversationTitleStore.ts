import { create } from 'zustand';

export interface ConversationTitleStore {
  conversationTitle: string | null;
  setConversationTitle: (title: string | null) => void;
}

export const useConversationTitleStore = create<ConversationTitleStore>((set) => ({
  conversationTitle: null,
  setConversationTitle: (title) => set({ conversationTitle: title }),
}));

/** Alias for drop-in replacement of useConversationTitle. */
export const useConversationTitle = useConversationTitleStore;
