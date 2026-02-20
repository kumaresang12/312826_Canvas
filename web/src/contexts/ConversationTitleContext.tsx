import type { ReactNode } from 'react';
import React, { createContext, useCallback, useContext, useState } from 'react';

/**
 * Conversation Title Context
 *
 * Single source of truth for the conversation title (from ConversationTitle form field).
 * Used by Canvas for the default doc tab title. Updated by FormMessagePlugin/ChatPanel
 * when the user submits the ConversationTitle form.
 */
export interface ConversationTitleContextValue {
  conversationTitle: string | null;
  setConversationTitle: (title: string | null) => void;
}

const ConversationTitleContext = createContext<ConversationTitleContextValue | undefined>(
  undefined
);

export const ConversationTitleProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [conversationTitle, setConversationTitleState] = useState<string | null>(null);

  const setConversationTitle = useCallback((title: string | null) => {
    setConversationTitleState(title);
  }, []);

  const value: ConversationTitleContextValue = {
    conversationTitle,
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
