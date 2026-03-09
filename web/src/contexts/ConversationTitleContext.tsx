import type { ReactNode } from 'react';
import React, { createContext, useCallback, useContext, useState } from 'react';

/**
 * Re-exports conversation title store from Zustand.
 * @deprecated Import from '../stores' or use useConversationTitleStore instead.
 */
export {
  // useConversationTitle,
  useConversationTitleStore
} from '../stores/conversationTitleStore';
export type { ConversationTitleStore } from '../stores/conversationTitleStore';

/**
 * Conversation Title Context
 *
 * Single source of truth for the conversation title (from ConversationTitle form field).
 * Used by Canvas for the default doc tab title. Updated by FormMessagePlugin/ChatPanel
 * when the user submits the ConversationTitle form.
 */
export interface ConversationTitleContextValue {
  conversationTitle: string | null;
  getConversationTitle: (chatSessionId?: string) => string | null;
  setConversationTitle: (title: string | null, chatSessionId?: string) => void;
}

const ConversationTitleContext = createContext<ConversationTitleContextValue | undefined>(
  undefined
);

export const ConversationTitleProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [conversationTitle, setConversationTitleState] = useState<string | null>(null);
  const [conversationTitlesByChat, setConversationTitlesByChat] = useState<Record<string, string>>(
    {}
  );

  const getConversationTitle = useCallback(
    (chatSessionId?: string) => {
      if (!chatSessionId) return conversationTitle;
      return conversationTitlesByChat[chatSessionId] ?? null;
    },
    [conversationTitle, conversationTitlesByChat]
  );

  const setConversationTitle = useCallback((title: string | null, chatSessionId?: string) => {
    setConversationTitleState(title);
    if (!chatSessionId) return;
    const trimmed = title?.trim();
    setConversationTitlesByChat((prev) => {
      if (!trimmed) {
        if (!(chatSessionId in prev)) return prev;
        const next = { ...prev };
        delete next[chatSessionId];
        return next;
      }
      if (prev[chatSessionId] === trimmed) return prev;
      return {
        ...prev,
        [chatSessionId]: trimmed,
      };
    });
  }, []);

  const value: ConversationTitleContextValue = {
    conversationTitle,
    getConversationTitle,
    setConversationTitle,
  };

  return (
    <ConversationTitleContext.Provider value={value}>{children}</ConversationTitleContext.Provider>
  );
};

export function useConversationTitle(): ConversationTitleContextValue {
  const context = useContext(ConversationTitleContext);
  if (context === undefined) {
    throw new Error('useConversationTitle must be used within a ConversationTitleProvider');
  }
  return context;
}
