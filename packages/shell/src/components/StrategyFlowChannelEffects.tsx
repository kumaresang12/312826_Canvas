import type { ReactNode } from 'react';
import React, { useEffect } from 'react';

import strategyFlowJson from '../data/journey-flow.json';
import { MOCK_DRAFTS_API_RESPONSE } from '../data/mockDraftsApiResponse';
import { mockJourneyDraftWithSubsteps } from '../data/mockJourneyDraftWithSubsteps';
import { useStrategyFlowStore } from '../stores/strategyFlowStore';
import type { StrategyFlowDocument } from '../utils/journeyFlowTypes';
import {
  normalizeStrategyFlowDocument,
  parseAndValidateStrategyFlow,
} from '../utils/journeyFlowTypes';

/** Validated journey-flow.json as default for console helper. */
const defaultStrategyFlowDoc = parseAndValidateStrategyFlow(
  normalizeStrategyFlowDocument(strategyFlowJson as unknown)
) as StrategyFlowDocument | null;

declare global {
  interface Window {
    loadStrategyFlowToCanvas?: (doc?: StrategyFlowDocument) => void;
    /** Load mock draft with sub-steps (parentStepId hierarchy) to test the design. */
    loadMockJourneyDraftWithSubsteps?: () => void;
    STRATEGY_FLOW_JSON?: StrategyFlowDocument;
  }
}

/**
 * Registers window helpers and load-mock-draft event; uses strategy flow store.
 * Renders children only. No context – consumers use useStrategyFlowStore / useStrategyFlowChannel.
 */
export const StrategyFlowChannelEffects: React.FC<{ children: ReactNode }> = ({ children }) => {
  const setDocument = useStrategyFlowStore((s) => s.setDocument);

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
          '[loadStrategyFlowToCanvas] No document to load. journey-flow.json may be invalid.'
        );
      }
    };

    window.loadMockJourneyDraftWithSubsteps = () => {
      const validated = parseAndValidateStrategyFlow(mockJourneyDraftWithSubsteps);
      if (validated) {
        setDocument(validated);
        console.info('[loadMockJourneyDraftWithSubsteps] Loaded flow with sub-steps onto canvas.');
      } else {
        console.warn('[loadMockJourneyDraftWithSubsteps] Document failed validation.');
      }
    };

    return () => {
      delete window.loadStrategyFlowToCanvas;
      delete window.loadMockJourneyDraftWithSubsteps;
      delete window.STRATEGY_FLOW_JSON;
    };
  }, [setDocument]);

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

  return <>{children}</>;
};
