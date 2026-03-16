import type { ReactNode } from 'react';
import React, { createContext, useCallback, useContext } from 'react';

import { useConversationTitleStore } from '../stores/conversationTitleStore';

/**
 * Re-exports conversation title store from Zustand.
 * @deprecated Import from '../stores' or use useConversationTitleStore instead.
 */
export { useConversationTitleStore } from '../stores/conversationTitleStore';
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
  const conversationTitle = useConversationTitleStore((s) => s.conversationTitle);
  const getConversationTitleFromStore = useConversationTitleStore((s) => s.getConversationTitle);
  const setConversationTitleInStore = useConversationTitleStore((s) => s.setConversationTitle);

  const getConversationTitle = useCallback(
    (chatSessionId?: string) => {
      return getConversationTitleFromStore(chatSessionId);
    },
    [getConversationTitleFromStore]
  );

  const setConversationTitle = useCallback(
    (title: string | null, chatSessionId?: string) => {
      setConversationTitleInStore(title, chatSessionId);
    },
    [setConversationTitleInStore]
  );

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
