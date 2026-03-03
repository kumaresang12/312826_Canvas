import type { ReactNode } from 'react';
import React, { createContext, useCallback, useContext, useEffect, useRef } from 'react';

import strategyFlowJson from '../data/journey-flow.json';
import { MOCK_DRAFTS_API_RESPONSE } from '../data/mockDraftsApiResponse';
import { mockJourneyDraftWithPhases } from '../data/mockJourneyDraftWithPhases';
import type { StrategyFlowDocument } from '../utils/journeyFlowTypes';
import {
  normalizeStrategyFlowDocument,
  parseAndValidateStrategyFlow,
} from '../utils/journeyFlowTypes';

import { useStrategyFlowStore } from './JourneyFlowStoreContext';

/** Validated journey-flow.json (normalized: phases [], edges from mapStepId) as default. */
const defaultStrategyFlowDoc = parseAndValidateStrategyFlow(
  normalizeStrategyFlowDocument(strategyFlowJson as unknown)
) as StrategyFlowDocument | null;

/** Console helper: call from DevTools to load a strategy flow onto the canvas (temporary/testing). */
declare global {
  interface Window {
    /** Load strategy flow to canvas. Call with no args to load journey-flow.json; or pass a doc. */
    loadStrategyFlowToCanvas?: (doc?: StrategyFlowDocument) => void;
    /** Default strategy flow from journey-flow.json (for console: loadStrategyFlowToCanvas(STRATEGY_FLOW_JSON)). */
    STRATEGY_FLOW_JSON?: StrategyFlowDocument;
    /** Dev-only: load mock draft with phases into canvas (use when chat panel emits are not available). */
    loadMockJourneyDraft?: () => void;
  }
}

export interface StrategyFlowChannelContextValue {
  /**
   * Load a strategy flow into the central store (e.g. when API/chat returns strategy flow JSON).
   * Canvas and other consumers read from the store – no need to call the API again.
   * No-ops while document is frozen (e.g. during journey run to prevent overwriting with empty/minimal doc).
   */
  loadStrategyFlowFromChat: (doc: StrategyFlowDocument) => void;
  /** Freeze document loads (true when journey run started; clear on journey_created/updated so canvas is not overwritten). */
  setDocumentFreeze: (freeze: boolean) => void;
}

const StrategyFlowChannelContext = createContext<StrategyFlowChannelContextValue | undefined>(
  undefined
);

export const StrategyFlowChannelProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { setDocument } = useStrategyFlowStore();
  const documentFreezeRef = useRef(false);

  const setDocumentFreeze = useCallback((freeze: boolean) => {
    documentFreezeRef.current = freeze;
  }, []);

  const loadStrategyFlowFromChat = useCallback(
    (doc: StrategyFlowDocument) => {
      if (documentFreezeRef.current) return;
      const normalized = normalizeStrategyFlowDocument(doc);
      const validated = parseAndValidateStrategyFlow(normalized);
      if (validated) setDocument(validated);
    },
    [setDocument]
  );

  const value: StrategyFlowChannelContextValue = {
    loadStrategyFlowFromChat,
    setDocumentFreeze,
  };

  // Do not load flow on mount; expose loadStrategyFlowToCanvas() and STRATEGY_FLOW_JSON for console/trigger
  useEffect(() => {
    const defaultDoc =
      defaultStrategyFlowDoc ??
      parseAndValidateStrategyFlow(normalizeStrategyFlowDocument(strategyFlowJson as unknown));
    if (defaultDoc) {
      window.STRATEGY_FLOW_JSON = defaultDoc as StrategyFlowDocument;
    }
    window.loadStrategyFlowToCanvas = (doc?: StrategyFlowDocument) => {
      const toLoad =
        doc ??
        defaultStrategyFlowDoc ??
        parseAndValidateStrategyFlow(normalizeStrategyFlowDocument(strategyFlowJson as unknown));
      if (toLoad) {
        setDocument(toLoad as StrategyFlowDocument);
      } else {
        console.warn(
          '[loadStrategyFlowToCanvas] No document to load. journey-flow.json may be invalid (check phases, steps, edges).'
        );
      }
    };

    if (import.meta.env.DEV) {
      window.loadMockJourneyDraft = () => {
        const normalized = normalizeStrategyFlowDocument(mockJourneyDraftWithPhases);
        const validated = parseAndValidateStrategyFlow(normalized);
        if (validated) {
          setDocument(validated);
          console.info(
            '[loadMockJourneyDraft] Loaded mock draft with phases into canvas. Use when chat panel emits are not available.'
          );
        } else {
          console.warn('[loadMockJourneyDraft] Mock document failed validation.');
        }
      };
    }

    return () => {
      delete window.loadStrategyFlowToCanvas;
      delete window.STRATEGY_FLOW_JSON;
      if (import.meta.env.DEV) delete window.loadMockJourneyDraft;
    };
  }, [setDocument]);

  // Window event: load-mock-draft – push mock drafts API response (or detail.flow_json) to canvas
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ flow_json?: unknown } | null | undefined>).detail;
      const payload =
        detail != null && typeof detail === 'object' && detail.flow_json != null
          ? detail.flow_json
          : detail != null && typeof detail === 'object' && 'steps' in detail
            ? detail
            : MOCK_DRAFTS_API_RESPONSE.flow_json;
      const normalized = normalizeStrategyFlowDocument(payload);
      const validated = parseAndValidateStrategyFlow(normalized);
      if (validated) {
        setDocument(validated);
        console.info('[load-mock-draft] Loaded flow onto canvas.');
      } else {
        console.warn('[load-mock-draft] Document failed validation.');
      }
    };
    window.addEventListener('load-mock-draft', handler);
    return () => window.removeEventListener('load-mock-draft', handler);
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
    throw new Error('useStrategyFlowChannel must be used within a StrategyFlowChannelProvider');
  }
  return context;
}
