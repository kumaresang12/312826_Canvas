import type { ReactNode } from 'react';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

import type { StrategyFlowDocument } from '../utils/strategyFlowTypes';

/** Console helper: call from DevTools to load a strategy flow JSON onto the canvas (temporary/testing). */
declare global {
  interface Window {
    loadStrategyFlowToCanvas?: (doc: StrategyFlowDocument) => void;
  }
}

export interface StrategyFlowChannelContextValue {
  /**
   * Latest strategy flow document pushed from chat (null after consumed or when none).
   * Canvas should listen to this and load into the flow view when set.
   */
  strategyFlowFromChat: StrategyFlowDocument | null;
  /**
   * Emit a strategy flow from chat → canvas. Call when chat/API returns a strategy flow
   * (e.g. from streamed response or structured message).
   */
  loadStrategyFlowFromChat: (doc: StrategyFlowDocument) => void;
  /**
   * Clear the pending strategy flow (e.g. after canvas has loaded it).
   */
  clearStrategyFlowFromChat: () => void;
}

const StrategyFlowChannelContext = createContext<
  StrategyFlowChannelContextValue | undefined
>(undefined);

export const StrategyFlowChannelProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  const [strategyFlowFromChat, setStrategyFlowFromChat] =
    useState<StrategyFlowDocument | null>(null);

  const loadStrategyFlowFromChat = useCallback((doc: StrategyFlowDocument) => {
    setStrategyFlowFromChat(doc);
  }, []);

  const clearStrategyFlowFromChat = useCallback(() => {
    setStrategyFlowFromChat(null);
  }, []);

  const value: StrategyFlowChannelContextValue = {
    strategyFlowFromChat,
    loadStrategyFlowFromChat,
    clearStrategyFlowFromChat,
  };

  // Expose to console for temporary/testing: window.loadStrategyFlowToCanvas(json)
  useEffect(() => {
    window.loadStrategyFlowToCanvas = (doc: StrategyFlowDocument) => {
      loadStrategyFlowFromChat(doc);
    };
    return () => {
      delete window.loadStrategyFlowToCanvas;
    };
  }, [loadStrategyFlowFromChat]);

  return (
    <StrategyFlowChannelContext.Provider value={value}>
      {children}
    </StrategyFlowChannelContext.Provider>
  );
};

export function useStrategyFlowChannel(): StrategyFlowChannelContextValue {
  const context = useContext(StrategyFlowChannelContext);
  if (context === undefined) {
    throw new Error(
      'useStrategyFlowChannel must be used within a StrategyFlowChannelProvider'
    );
  }
  return context;
}
