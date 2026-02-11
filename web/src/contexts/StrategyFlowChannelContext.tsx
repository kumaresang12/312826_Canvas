import type { ReactNode } from 'react';
import React, { createContext, useCallback, useContext, useEffect } from 'react';

import type { StrategyFlowDocument } from '../utils/strategyFlowTypes';
import {
  normalizeStrategyFlowDocument,
  parseAndValidateStrategyFlow,
} from '../utils/strategyFlowTypes';

import { useStrategyFlowStore } from './StrategyFlowStoreContext';

import strategyFlowJson from '../data/strategy-flow.json';

/** Validated strategy-flow.json (normalized: phases [], edges from mapStepId) as default. */
const defaultStrategyFlowDoc = parseAndValidateStrategyFlow(
  normalizeStrategyFlowDocument(strategyFlowJson as unknown)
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
      const normalized = normalizeStrategyFlowDocument(doc);
      const validated = parseAndValidateStrategyFlow(normalized);
      if (validated) setDocument(validated);
    },
    [setDocument]
  );

  const value: StrategyFlowChannelContextValue = {
    loadStrategyFlowFromChat,
  };

  // Do not load flow on mount; expose loadStrategyFlowToCanvas() and STRATEGY_FLOW_JSON for console/trigger
  useEffect(() => {
    const defaultDoc =
      defaultStrategyFlowDoc ??
      parseAndValidateStrategyFlow(
        normalizeStrategyFlowDocument(strategyFlowJson as unknown)
      );
    if (defaultDoc) {
      window.STRATEGY_FLOW_JSON = defaultDoc as StrategyFlowDocument;
    }
    window.loadStrategyFlowToCanvas = (doc?: StrategyFlowDocument) => {
      const toLoad =
        doc ??
        defaultStrategyFlowDoc ??
        parseAndValidateStrategyFlow(
          normalizeStrategyFlowDocument(strategyFlowJson as unknown)
        );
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
