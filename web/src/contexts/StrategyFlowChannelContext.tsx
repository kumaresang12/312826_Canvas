import type { ReactNode } from 'react';
import React, { createContext, useCallback, useContext, useEffect } from 'react';

import type { StrategyFlowDocument } from '../utils/strategyFlowTypes';
import { parseAndValidateStrategyFlow } from '../utils/strategyFlowTypes';

import { useStrategyFlowStore } from './StrategyFlowStoreContext';

import strategyFlowJson from '../data/strategy-flow.json';

/** Validated strategy-flow.json as default source for loadStrategyFlowToCanvas(). */
const defaultStrategyFlowDoc = parseAndValidateStrategyFlow(
  strategyFlowJson as unknown
) as StrategyFlowDocument | null;

/** Console helper: call from DevTools to load a strategy flow onto the canvas (temporary/testing). */
declare global {
  interface Window {
    /** Load strategy flow to canvas. Call with no args to load strategy-flow.json; or pass a doc. */
    loadStrategyFlowToCanvas?: (doc?: StrategyFlowDocument) => void;
    /** Default strategy flow from strategy-flow.json (for console: loadStrategyFlowToCanvas(STRATEGY_FLOW_JSON)). */
    STRATEGY_FLOW_JSON?: StrategyFlowDocument;
  }
}

export interface StrategyFlowChannelContextValue {
  /**
   * Load a strategy flow into the central store (e.g. when API/chat returns strategy flow JSON).
   * Canvas and other consumers read from the store – no need to call the API again.
   */
  loadStrategyFlowFromChat: (doc: StrategyFlowDocument) => void;
}

const StrategyFlowChannelContext = createContext<
  StrategyFlowChannelContextValue | undefined
>(undefined);

export const StrategyFlowChannelProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  const { setDocument } = useStrategyFlowStore();

  const loadStrategyFlowFromChat = useCallback(
    (doc: StrategyFlowDocument) => {
      setDocument(doc);
    },
    [setDocument]
  );

  const value: StrategyFlowChannelContextValue = {
    loadStrategyFlowFromChat,
  };

  // Expose to console: loadStrategyFlowToCanvas() loads strategy-flow.json; loadStrategyFlowToCanvas(doc) loads custom doc
  useEffect(() => {
    const defaultDoc =
      defaultStrategyFlowDoc ??
      parseAndValidateStrategyFlow(strategyFlowJson as unknown);
    if (defaultDoc) {
      window.STRATEGY_FLOW_JSON = defaultDoc as StrategyFlowDocument;
    }
    window.loadStrategyFlowToCanvas = (doc?: StrategyFlowDocument) => {
      const toLoad =
        doc ??
        defaultStrategyFlowDoc ??
        parseAndValidateStrategyFlow(strategyFlowJson as unknown);
      if (toLoad) {
        setDocument(toLoad as StrategyFlowDocument);
        console.log(
          '[loadStrategyFlowToCanvas] Loaded:',
          toLoad.steps?.length ?? 0,
          'steps,',
          toLoad.phases?.length ?? 0,
          'phases'
        );
      } else {
        console.warn(
          '[loadStrategyFlowToCanvas] No document to load. strategy-flow.json may be invalid (check phases, steps, edges).'
        );
      }
    };
    return () => {
      delete window.loadStrategyFlowToCanvas;
      delete window.STRATEGY_FLOW_JSON;
    };
  }, [setDocument]);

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
