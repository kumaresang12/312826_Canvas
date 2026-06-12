/**
 * Hook to load and manage V3 hierarchical journey flow data from the API.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import type { StrategyFlowDocument as FlatStrategyFlowDocument } from '../utils/journeyFlowTypes';
import { migrateToV3, type StrategyFlowDocumentV3 } from '../utils/journeyFlowTypesV3';
import { useGetJourneyDraft } from '../api/session-api';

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

    if (!journeyId) {
      const cachedForContext = contextKey
        ? contextDocumentCacheRef.current[contextKey]
        : undefined;
      setDocument((prev) => {
        if (cachedForContext) return cachedForContext;
        if (!contextChanged && prev) return prev;
        if (contextChanged) return null;
        return prev ?? null;
      });
      setIsLoading(false);
      setError(null);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const flowDocument = await getJourneyDraft(journeyId);

      const hasPhases =
        flowDocument &&
        'phases' in flowDocument &&
        Array.isArray(flowDocument.phases);

      if (!hasPhases || !flowDocument.phases || flowDocument.phases.length === 0) {
        setIsLoading(false);
        return;
      }

      const hasHierarchicalStructure = 'subPhases' in (flowDocument.phases[0] || {});
      const migrationSource: FlatStrategyFlowDocument = flowDocument as unknown as FlatStrategyFlowDocument;
      const documentV3 = hasHierarchicalStructure
        ? migrateToV3({
            phases: migrationSource.phases?.map((phase) => ({ ...phase })),
            steps: migrationSource.steps?.map((step) => ({ ...step })),
            edges: migrationSource.edges,
            workflow: migrationSource.workflow,
            execution: migrationSource.execution as unknown as StrategyFlowDocumentV3['execution'],
            journey_description: flowDocument.journey_description,
          })
        : migrateToV3({
            phases: migrationSource.phases?.map((phase) => ({ ...phase })),
            steps: migrationSource.steps?.map((step) => ({ ...step })),
            edges: migrationSource.edges,
            workflow: migrationSource.workflow,
            execution: migrationSource.execution as unknown as StrategyFlowDocumentV3['execution'],
            journey_description: flowDocument.journey_description,
          });

      setDocument(documentV3);
      cacheDocumentForContext(documentV3);
      setIsLoading(false);
    } catch (err) {
      console.error('[useHierarchicalJourneyFlow] Error loading data:', err);
      setError(err instanceof Error ? err : new Error('Failed to load journey'));
      setIsLoading(false);
    }
  }, [journeyId, contextKey, getJourneyDraft, cacheDocumentForContext]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return {
    document,
    isLoading,
    error,
    reload: loadData,
  };
}
