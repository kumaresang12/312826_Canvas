/**
 * Hook to load and manage V3 hierarchical journey flow data from the API.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import type { StrategyFlowDocument as FlatStrategyFlowDocument } from '../utils/journeyFlowTypes';
import { cloneStrategyFlowDocument } from '../utils/journeyFlowTypes';
import { migrateToV3, type StrategyFlowDocumentV3 } from '../utils/journeyFlowTypesV3';
import { useGetJourneyDraft } from '../api/session-api';

function hierarchicalStepCount(
  doc: StrategyFlowDocumentV3 | null | undefined,
): number {
  if (!doc) return 0;
  let total = 0;
  for (const phase of doc.phases ?? []) {
    for (const subPhase of phase.subPhases ?? []) {
      total += subPhase.steps?.length ?? 0;
    }
  }
  return total;
}

interface UseHierarchicalJourneyFlowOptions {
  journeyId?: string;
  contextKey?: string;
}

interface UseHierarchicalJourneyFlowResult {
  document: StrategyFlowDocumentV3 | null;
  isLoading: boolean;
  error: Error | null;
  reload: () => void;
}

export function useHierarchicalJourneyFlow(
  options: UseHierarchicalJourneyFlowOptions = {}
): UseHierarchicalJourneyFlowResult {
  const { journeyId, contextKey } = options;
  const [document, setDocument] = useState<StrategyFlowDocumentV3 | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const getJourneyDraft = useGetJourneyDraft();
  const lastContextKeyRef = useRef<string | undefined>(contextKey);
  const contextDocumentCacheRef = useRef<Record<string, StrategyFlowDocumentV3>>({});
  const emptyPhaseRetryCountRef = useRef(0);
  const emptyPhaseRetryTimerRef = useRef<number | null>(null);
  const documentRef = useRef<StrategyFlowDocumentV3 | null>(null);
  documentRef.current = document;

  const clearEmptyPhaseRetryTimer = useCallback(() => {
    if (emptyPhaseRetryTimerRef.current != null) {
      window.clearTimeout(emptyPhaseRetryTimerRef.current);
      emptyPhaseRetryTimerRef.current = null;
    }
  }, []);

  const cacheDocumentForContext = useCallback(
    (doc: StrategyFlowDocumentV3) => {
      if (!contextKey) return;
      contextDocumentCacheRef.current[contextKey] = doc;
    },
    [contextKey],
  );

  const loadData = useCallback(async () => {
    const contextChanged = lastContextKeyRef.current !== contextKey;
    lastContextKeyRef.current = contextKey;

    // Don't load anything if no journeyId
    if (!journeyId) {
      clearEmptyPhaseRetryTimer();
      emptyPhaseRetryCountRef.current = 0;
      const cachedForContext = contextKey
        ? contextDocumentCacheRef.current[contextKey]
        : undefined;
      setDocument((prev) => {
        if (cachedForContext) return cachedForContext;
        // Keep the previous document when the context is the same (journeyId briefly undefined during session load).
        if (!contextChanged && prev) return prev;
        if (contextChanged) return null;
        return prev ?? null;
      });
      setIsLoading(false);
      setError(null);
      return;
    }

    const hasExistingDocument = (documentRef.current?.phases?.length ?? 0) > 0;
    if (!hasExistingDocument) {
      setIsLoading(true);
    }
    setError(null);

    try {
      const flowDocument = await getJourneyDraft(journeyId);
        // Check if response has hierarchical structure (V3) or flat structure
        const hasPhases = flowDocument && 
          'phases' in flowDocument && 
          Array.isArray(flowDocument.phases);
        
        if (!hasPhases || !flowDocument.phases || flowDocument.phases.length === 0) {
          const MAX_EMPTY_PHASE_RETRIES = 3;
          const EMPTY_PHASE_RETRY_DELAY_MS = 450;
          if (
            !documentRef.current &&
            emptyPhaseRetryCountRef.current < MAX_EMPTY_PHASE_RETRIES
          ) {
            emptyPhaseRetryCountRef.current += 1;
            clearEmptyPhaseRetryTimer();
            emptyPhaseRetryTimerRef.current = window.setTimeout(() => {
              void loadData();
            }, EMPTY_PHASE_RETRY_DELAY_MS);
            return;
          }

          clearEmptyPhaseRetryTimer();
          emptyPhaseRetryCountRef.current = 0;

          if (documentRef.current) {
            console.warn(
              '[useHierarchicalJourneyFlow] No phases in response, preserving previous document',
            );
          }
          setIsLoading(false);
          return;
        }

        clearEmptyPhaseRetryTimer();
        emptyPhaseRetryCountRef.current = 0;

        const migrationSource: FlatStrategyFlowDocument = flowDocument as unknown as FlatStrategyFlowDocument;
        const migrated = migrateToV3({
          phases: migrationSource.phases?.map((phase) => ({ ...phase })),
          steps: migrationSource.steps?.map((step) => ({ ...step })),
          edges: migrationSource.edges,
          workflow: migrationSource.workflow,
          execution: migrationSource.execution as unknown as StrategyFlowDocumentV3['execution'],
          journey_description: flowDocument.journey_description,
        });
        const prevStepCount = hierarchicalStepCount(documentRef.current);
        const nextStepCount = hierarchicalStepCount(migrated);
        if (prevStepCount > 0 && nextStepCount === 0) {
          clearEmptyPhaseRetryTimer();
          emptyPhaseRetryCountRef.current = 0;
          setIsLoading(false);
          return;
        }

        // Deep-clone so canvas CRUD/layout mutations never corrupt hook/cache state.
        const documentV3 = cloneStrategyFlowDocument(
          migrated as unknown as FlatStrategyFlowDocument,
        ) as unknown as StrategyFlowDocumentV3;

        const prevPhaseCount = documentRef.current?.phases?.length ?? 0;
        const nextPhaseCount = documentV3.phases?.length ?? 0;
        if (
          hasExistingDocument &&
          prevPhaseCount === nextPhaseCount &&
          prevStepCount === nextStepCount
        ) {
          setIsLoading(false);
          return;
        }

        setDocument(documentV3);
        cacheDocumentForContext(documentV3);
        setIsLoading(false);
    } catch (err) {
      console.error('[useHierarchicalJourneyFlow] Error loading data:', err);
      clearEmptyPhaseRetryTimer();
      emptyPhaseRetryCountRef.current = 0;
      setError(err instanceof Error ? err : new Error('Failed to load journey'));
      setIsLoading(false);
    }
  }, [
    journeyId,
    contextKey,
    getJourneyDraft,
    cacheDocumentForContext,
    clearEmptyPhaseRetryTimer,
  ]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    return () => {
      clearEmptyPhaseRetryTimer();
    };
  }, [clearEmptyPhaseRetryTimer]);

  return {
    document,
    isLoading,
    error,
    reload: loadData,
  };
}
