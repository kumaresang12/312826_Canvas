/**
 * Hook to load and manage V3 hierarchical journey flow data
 *
 * Note: To apply the Graphik font family to journey flow UI, ensure your consuming component or global CSS includes:
 *
 *   font-family: 'Graphik', 'Inter', 'Helvetica Neue', Arial, sans-serif;
 *
 * Example (in a React component):
 *   <div style={{ fontFamily: 'Graphik, Inter, Helvetica Neue, Arial, sans-serif' }}>...</div>
 *
 * Or add to your CSS:
 *   body { font-family: 'Graphik', 'Inter', 'Helvetica Neue', Arial, sans-serif; }
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import type { StrategyFlowDocument as FlatStrategyFlowDocument } from '../utils/journeyFlowTypes';
import { migrateToV3, type StrategyFlowDocumentV3, type JourneyFlowV3 } from '../utils/journeyFlowTypesV3';
import { useGetJourneyDraft } from '../api/session-api';

// Sample V2.5 data: phases → subPhases → steps (no subSteps)
const SAMPLE_V3_JOURNEY: JourneyFlowV3 = {
  project_id: null,
  flow_json: {
    $schema: 'workflow-definition-v2.5',
    version: '2.5',
    workflow: {
      id: 'workflow-6dfb11fc-1c1d-4c01-aba9-0e92b7d7f202',
      title: 'Workflow',
      description: ''
    },
    phases: [
      {
        id: 'phase-1',
        order: 1,
        title: 'Discovery & Assessment',
        phaseIndex: 1,
        description: '',
        subPhases: [
          {
            id: 'subphase-1-1',
            parentPhaseId: 'phase-1',
            title: 'Discovery & Assessment',
            order: 1,
            description: '',
            steps: [
              {
                id: 'step-1-1-1',
                order: 1,
                title: 'Application Portfolio Assessment',
                status: 'pending',
                stepType: 'task'
              }
            ]
          }
        ]
      },
      {
        id: 'phase-2',
        order: 2,
        title: 'Strategy & Design',
        phaseIndex: 2,
        description: '',
        subPhases: [
          {
            id: 'subphase-2-2',
            parentPhaseId: 'phase-2',
            title: 'Strategy & Design',
            order: 2,
            description: '',
            steps: [
              {
                id: 'step-2-2-2',
                order: 2,
                title: 'Support Requirements Analysis',
                status: 'pending',
                stepType: 'task'
              },
              {
                id: 'step-2-2-3',
                order: 3,
                title: 'Support Operating Model Design',
                status: 'pending',
                stepType: 'task'
              }
            ]
          }
        ]
      },
      {
        id: 'phase-3',
        order: 3,
        title: 'Implementation & Build',
        phaseIndex: 3,
        description: '',
        subPhases: [
          {
            id: 'subphase-3-3',
            parentPhaseId: 'phase-3',
            title: 'Implementation & Build',
            order: 3,
            description: '',
            steps: [
              {
                id: 'step-3-3-4',
                order: 4,
                title: 'Support Infrastructure Setup',
                status: 'pending',
                stepType: 'task'
              },
              {
                id: 'step-3-3-5',
                order: 5,
                title: 'Knowledge Transfer Execution',
                status: 'pending',
                stepType: 'task'
              }
            ]
          }
        ]
      },
      {
        id: 'phase-4',
        order: 4,
        title: 'Delivery & Launch',
        phaseIndex: 4,
        description: '',
        subPhases: [
          {
            id: 'subphase-4-4',
            parentPhaseId: 'phase-4',
            title: 'Delivery & Launch',
            order: 4,
            description: '',
            steps: [
              {
                id: 'step-4-4-6',
                order: 6,
                title: 'Support Operations Launch',
                status: 'pending',
                stepType: 'task'
              }
            ]
          }
        ]
      }
    ],
    edges: [],
    execution: {
      status: 'idle',
      progress: {
        percentage: 0,
        success: 0,
        failed: 0,
        warning: 0,
        timeElapsed: '00:00'
      }
    }
  },
  flow_metadata: {
    schemaVersion: '2.5',
    hierarchyLevels: ['phase', 'subPhase', 'step']
  },
  version: 3,
  status: 'ACTIVE',
  journey_title: 'Workflow'
};

interface UseHierarchicalJourneyFlowOptions {
  journeyId?: string;
  contextKey?: string;
  useSampleData?: boolean;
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
  const { journeyId, contextKey, useSampleData = false } = options;
  const [document, setDocument] = useState<StrategyFlowDocumentV3 | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const getJourneyDraft = useGetJourneyDraft();
  const getJourneyDraftRef = useRef(getJourneyDraft);
  getJourneyDraftRef.current = getJourneyDraft;
  const lastContextKeyRef = useRef<string | undefined>(contextKey);
  const contextDocumentCacheRef = useRef<Record<string, StrategyFlowDocumentV3>>({});
  const documentRef = useRef<StrategyFlowDocumentV3 | null>(null);
  const lastLoadedKeyRef = useRef<string | null>(null);
  const emptyPhaseRetryCountRef = useRef(0);
  const emptyPhaseRetryTimerRef = useRef<number | null>(null);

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

    // Don't load anything if no journeyId and not using sample data
    if (!journeyId && !useSampleData) {
      console.log('[useHierarchicalJourneyFlow] No journeyId and not using sample data - returning null for context');
      clearEmptyPhaseRetryTimer();
      emptyPhaseRetryCountRef.current = 0;
      const cachedForContext = contextKey
        ? contextDocumentCacheRef.current[contextKey]
        : undefined;
      setDocument((prev) => {
        // If we have a cached document for this specific context key, restore it.
        if (cachedForContext) return cachedForContext;
        // Context changed (e.g. switched to a new/pending tab that has no journey) →
        // return null so the parent knows there is nothing to render here.
        // Do NOT fall back to the previous document: that is exactly the bleed-through bug.
        if (contextChanged) return null;
        // Same context, no journey yet – keep whatever is already shown (avoids
        // clearing the view mid-session before a journeyId arrives).
        return prev ?? null;
      });
      setIsLoading(false);
      setError(null);
      return;
    }

    const loadKey = `${contextKey ?? "none"}:${journeyId ?? "none"}`;
    if (
      !useSampleData &&
      journeyId &&
      lastLoadedKeyRef.current === loadKey &&
      (documentRef.current?.phases?.length ?? 0) > 0
    ) {
      setIsLoading(false);
      setError(null);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      if (useSampleData) {
        // Use sample data for demo/development (only when explicitly requested)
        console.log('[useHierarchicalJourneyFlow] Loading sample data');
        clearEmptyPhaseRetryTimer();
        emptyPhaseRetryCountRef.current = 0;
        setDocument(SAMPLE_V3_JOURNEY.flow_json);
        cacheDocumentForContext(SAMPLE_V3_JOURNEY.flow_json);
        setIsLoading(false);
      } else if (journeyId) {
        // Fetch from /v1/journeys/{journeyId}/draft API
        console.log('[useHierarchicalJourneyFlow] Fetching from API for journeyId:', journeyId);
        const flowDocument = await getJourneyDraftRef.current(journeyId);
        console.log('[useHierarchicalJourneyFlow] API response received:', {
          hasDocument: !!flowDocument,
          hasPhases: flowDocument && 'phases' in flowDocument && Array.isArray(flowDocument.phases),
          phasesCount: flowDocument?.phases?.length ?? 0,
          firstPhase: flowDocument?.phases?.[0]
        });
        
        // Check if response has hierarchical structure (V3) or flat structure
        const hasPhases = flowDocument && 
          'phases' in flowDocument && 
          Array.isArray(flowDocument.phases);
        
        if (!hasPhases || !flowDocument.phases || flowDocument.phases.length === 0) {
          const MAX_EMPTY_PHASE_RETRIES = 3;
          const EMPTY_PHASE_RETRY_DELAY_MS = 450;
          if (!documentRef.current && emptyPhaseRetryCountRef.current < MAX_EMPTY_PHASE_RETRIES) {
            emptyPhaseRetryCountRef.current += 1;
            const retryAttempt = emptyPhaseRetryCountRef.current;
            console.warn(
              `[useHierarchicalJourneyFlow] Empty phases response; retrying (${retryAttempt}/${MAX_EMPTY_PHASE_RETRIES})`,
            );
            clearEmptyPhaseRetryTimer();
            emptyPhaseRetryTimerRef.current = window.setTimeout(() => {
              void loadData();
            }, EMPTY_PHASE_RETRY_DELAY_MS);
            return;
          }

          console.warn(
            '[useHierarchicalJourneyFlow] No phases in response, preserving previous document',
          );
          clearEmptyPhaseRetryTimer();
          emptyPhaseRetryCountRef.current = 0;
          setIsLoading(false);
          return;
        }

        clearEmptyPhaseRetryTimer();
        emptyPhaseRetryCountRef.current = 0;
        
        const hasHierarchicalStructure = 'subPhases' in (flowDocument.phases[0] || {});
        
        console.log('[useHierarchicalJourneyFlow] Has hierarchical structure:', hasHierarchicalStructure);
        console.log('[useHierarchicalJourneyFlow] Setting document with', flowDocument.phases.length, 'phases');
        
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
        lastLoadedKeyRef.current = loadKey;
        window.dispatchEvent(new CustomEvent("journey-execute-stream-end"));
      }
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
    useSampleData,
    cacheDocumentForContext,
    clearEmptyPhaseRetryTimer,
  ]);

  const reload = useCallback(() => {
    lastLoadedKeyRef.current = null;
    void loadData();
  }, [loadData]);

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
    reload,
  };
}

export { SAMPLE_V3_JOURNEY };
